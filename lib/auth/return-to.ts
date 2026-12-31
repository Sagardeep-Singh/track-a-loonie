const DEFAULT_AFTER_SIGN_IN = '/dashboard';
const AUTHORIZE_PATH = '/api/auth/oauth2/authorize';

const ALLOWED_RETURNS = [
  /^\/upgrade(?:\?[\w=&%.-]*)?$/,
  /^\/api\/auth\/oauth2\/authorize\?[\w=&%.+-]*$/,
];

/**
 * Where to land after signing in. Only in-app paths on an allowlist are
 * honoured, so `?next=` can't be used as an open redirect; anything else
 * falls back to the dashboard. Today that's the checkout a signed-out
 * visitor started from the pricing page, and an app connection (OAuth) started
 * in Claude.
 */
export const safeReturnTo = (value: unknown): string =>
  typeof value === 'string' && ALLOWED_RETURNS.some((allowed) => allowed.test(value))
    ? value
    : DEFAULT_AFTER_SIGN_IN;

/** `?next=` for an auth link, or '' when there's nothing to carry over. */
export const nextQuery = (next: string | undefined): string =>
  next && safeReturnTo(next) === next ? `?next=${encodeURIComponent(next)}` : '';

export type SearchParams = Record<string, string | string[] | undefined>;

/** Page `searchParams` back into a query, repeated keys included. */
export const toQuery = (params: SearchParams): URLSearchParams =>
  new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) =>
      value === undefined ? [] : [value].flat().map((v) => [key, v]),
    ),
  );

/**
 * Better Auth sends a signed-out visitor who is connecting an app to /login (and
 * a signed-in one to /connect) with the whole authorize request in the query.
 * This turns it back into the authorize URL to return to after signing in, or
 * undefined for any other visit. Its signature and expiry are left out:
 * authorize signs a fresh set. So is a request to sign in again, which would
 * otherwise send the visitor back to /login forever.
 */
export const authorizeReturnTo = (params: SearchParams): string | undefined => {
  if (!params.client_id || !params.response_type) return undefined;
  const query = toQuery(params);
  for (const key of new Set(query.keys())) {
    if (key === 'sig' || key === 'exp' || key.startsWith('ba_')) query.delete(key);
  }
  const prompt = (query.get('prompt') ?? '')
    .split(' ')
    .filter((value) => value && value !== 'login' && value !== 'create');
  if (prompt.length > 0) query.set('prompt', prompt.join(' '));
  else query.delete('prompt');
  query.delete('max_age');
  const target = `${AUTHORIZE_PATH}?${query}`;
  return safeReturnTo(target) === target ? target : undefined;
};

/** Whether an authorize request is past the `exp` it was signed with. */
export const hasExpired = (query: URLSearchParams, now: Date = new Date()): boolean =>
  Number(query.get('exp')) * 1000 < now.getTime();
