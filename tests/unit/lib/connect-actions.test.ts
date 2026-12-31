import { beforeEach, describe, expect, it, vi } from 'vitest';

const { oauth2ConsentMock, signOutMock, sessionMock, assertFeatureMock } = vi.hoisted(() => ({
  oauth2ConsentMock: vi.fn(),
  signOutMock: vi.fn(),
  sessionMock: vi.fn(),
  assertFeatureMock: vi.fn(),
}));

class RedirectSignal extends Error {
  constructor(public readonly url: string) {
    super(`redirect ${url}`);
  }
}

vi.mock('@/lib/auth/auth', () => ({
  auth: { api: { oauth2Consent: oauth2ConsentMock, signOut: signOutMock } },
}));
vi.mock('@/lib/auth/session', () => ({ getServerAuthSession: sessionMock }));
vi.mock('@/lib/services/entitlements', () => ({ assertFeature: assertFeatureMock }));
vi.mock('next/headers', () => ({ headers: vi.fn().mockResolvedValue(new Headers()) }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));

const { answerConnectionAction, switchAccountAction } = await import('@/lib/auth/connect-actions');
const { APIError } = await import('better-auth/api');
const { PlanRestrictionError } = await import('@/lib/services/common');

const form = (fields: Record<string, string>): FormData => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const answer = (value: string): Promise<string | undefined> =>
  answerConnectionAction('client_id=c&sig=s', undefined, form({ answer: value }));

beforeEach(() => {
  vi.clearAllMocks();
  sessionMock.mockResolvedValue({ user: { id: 'user-1' } });
  assertFeatureMock.mockResolvedValue(undefined);
  oauth2ConsentMock.mockResolvedValue({ redirect: true, url: 'https://claude.ai/callback' });
});

describe('answerConnectionAction', () => {
  it('approves the signed request and returns to the app', async () => {
    await expect(answer('connect')).rejects.toMatchObject({ url: 'https://claude.ai/callback' });
    expect(assertFeatureMock).toHaveBeenCalledWith('user-1', 'aiConnector');
    expect(oauth2ConsentMock).toHaveBeenCalledWith(
      expect.objectContaining({ body: { accept: true, oauth_query: 'client_id=c&sig=s' } }),
    );
  });

  it('gives no access when the plan does not include the connector', async () => {
    assertFeatureMock.mockRejectedValue(new PlanRestrictionError('no', 'feature', 'aiConnector'));

    await expect(answer('connect')).rejects.toThrow(PlanRestrictionError);
    expect(oauth2ConsentMock).not.toHaveBeenCalled();
  });

  it('declines for anything but Connect, on any plan', async () => {
    await expect(answer('cancel')).rejects.toThrow(RedirectSignal);
    expect(assertFeatureMock).not.toHaveBeenCalled();
    expect(oauth2ConsentMock).toHaveBeenCalledWith(
      expect.objectContaining({ body: { accept: false, oauth_query: 'client_id=c&sig=s' } }),
    );
  });

  it('asks to start again when the request is refused or the session is gone', async () => {
    oauth2ConsentMock.mockRejectedValue(new APIError('BAD_REQUEST'));
    await expect(answer('connect')).resolves.toContain('expired');

    sessionMock.mockResolvedValue(null);
    await expect(answer('connect')).resolves.toContain('expired');
  });
});

describe('switchAccountAction', () => {
  it('signs out and only carries an allowed return path', async () => {
    const next = '/api/auth/oauth2/authorize?client_id=c';
    await expect(switchAccountAction(form({ next }))).rejects.toMatchObject({
      url: `/login?next=${encodeURIComponent(next)}`,
    });
    await expect(switchAccountAction(form({ next: 'https://evil.example' }))).rejects.toMatchObject(
      { url: '/login' },
    );
    expect(signOutMock).toHaveBeenCalledTimes(2);
  });
});
