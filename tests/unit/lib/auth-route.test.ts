import { beforeEach, describe, expect, it, vi } from 'vitest';

const { handleMock, checkRateLimitMock } = vi.hoisted(() => ({
  handleMock: vi.fn(),
  checkRateLimitMock: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/auth/auth', () => ({ auth: {} }));
vi.mock('better-auth/next-js', () => ({
  toNextJsHandler: () => ({ GET: handleMock, POST: handleMock }),
}));
vi.mock('@/lib/services/rateLimit', async () => ({
  ...(await vi.importActual<typeof import('@/lib/services/rateLimit')>('@/lib/services/rateLimit')),
  checkRateLimit: checkRateLimitMock,
}));

const { GET, POST } = await import('@/app/api/auth/[...all]/route');
const { RateLimitedError } = await import('@/lib/services/rateLimit');

const request = (path: string): Request =>
  new Request(`http://localhost:3000/api/auth${path}`, {
    headers: { 'x-forwarded-for': '1.2.3.4' },
  });

beforeEach(() => {
  vi.clearAllMocks();
  handleMock.mockResolvedValue(new Response('handled'));
  checkRateLimitMock.mockRejectedValue(new RateLimitedError(1000));
});

describe('/api/auth', () => {
  it.each([
    ['GET', GET],
    ['POST', POST],
  ])('limits authorize by IP on %s', async (_method, handler) => {
    const response = await handler(request('/oauth2/authorize?client_id=c'));
    expect(response.status).toBe(429);
    expect(checkRateLimitMock.mock.calls[0].slice(0, 2)).toEqual(['oauth-authorize:ip', '1.2.3.4']);
    expect(handleMock).not.toHaveBeenCalled();
  });

  it('never limits the token endpoint, which all of Claude shares', async () => {
    expect((await POST(request('/oauth2/token'))).status).toBe(200);
    expect(checkRateLimitMock).not.toHaveBeenCalled();
  });
});
