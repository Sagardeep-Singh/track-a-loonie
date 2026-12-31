import { beforeEach, describe, expect, it, vi } from 'vitest';

const { isConnectionActiveMock, hasFeatureMock, checkRateLimitMock } = vi.hoisted(() => ({
  isConnectionActiveMock: vi.fn(),
  hasFeatureMock: vi.fn(),
  checkRateLimitMock: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/services/connectedApps', () => ({ isConnectionActive: isConnectionActiveMock }));
vi.mock('@/lib/services/entitlements', () => ({ hasFeature: hasFeatureMock }));
vi.mock('@/lib/services/rateLimit', async () => ({
  ...(await vi.importActual<typeof import('@/lib/services/rateLimit')>('@/lib/services/rateLimit')),
  checkRateLimit: checkRateLimitMock,
}));

const { runTool } = await import('@/lib/mcp/run-tool');
const { RateLimitedError } = await import('@/lib/services/rateLimit');
const { ServiceValidationError } = await import('@/lib/services/common');

const caller = { userId: 'user-1', clientId: 'claude' };
const load = vi.fn();
const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

const call = async (): Promise<{ isError: boolean; text: string }> => {
  const result = await runTool(caller, 'list_accounts', load);
  const [content] = result.content;
  return { isError: result.isError ?? false, text: content.type === 'text' ? content.text : '' };
};

beforeEach(() => {
  vi.clearAllMocks();
  isConnectionActiveMock.mockResolvedValue(true);
  hasFeatureMock.mockResolvedValue(true);
  checkRateLimitMock.mockResolvedValue(undefined);
  load.mockResolvedValue({ payee: 'Corner Store' });
});

describe('runTool', () => {
  it('returns the result as JSON text', async () => {
    await expect(call()).resolves.toEqual({ isError: false, text: '{"payee":"Corner Store"}' });
    expect(hasFeatureMock).toHaveBeenCalledWith('user-1', 'aiConnector');
  });

  it('refuses a disconnected app before looking at the plan', async () => {
    isConnectionActiveMock.mockResolvedValue(false);

    const result = await call();
    expect(result.isError).toBe(true);
    expect(result.text).toContain('This connection was removed');
    expect(hasFeatureMock).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it('points a user without Plus at the upgrade page before counting the call', async () => {
    hasFeatureMock.mockResolvedValue(false);

    const result = await call();
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/part of Plus\. Upgrade at .+\/upgrade\./);
    expect(checkRateLimitMock).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });

  it('says how long to wait when rate limited', async () => {
    checkRateLimitMock.mockRejectedValue(new RateLimitedError(30_000));

    await expect(call()).resolves.toEqual({
      isError: true,
      text: 'Too many requests. Try again in 1 minute.',
    });
    expect(load).not.toHaveBeenCalled();
  });

  it("passes on a service's own message", async () => {
    load.mockRejectedValue(new ServiceValidationError('Invalid cursor'));
    await expect(call()).resolves.toEqual({ isError: true, text: 'Invalid cursor' });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('hides an unexpected error behind a reference that is also in the log', async () => {
    load.mockRejectedValue(new Error('row for Corner Store is broken'));

    const { isError, text } = await call();
    const reference = text.split('Reference: ')[1];
    const logged = String(errorSpy.mock.calls[0][0]);

    expect(isError).toBe(true);
    expect(text).not.toContain('Corner Store');
    expect(logged).toContain(reference);
    expect(logged).not.toContain('Corner Store');
  });

  it('asks for a narrower request instead of returning an oversized result', async () => {
    load.mockResolvedValue('x'.repeat(60_001));
    const result = await call();
    expect(result.isError).toBe(true);
    expect(result.text).toContain('too large');
  });

  it('logs the call without its result', async () => {
    await call();
    const logged = String(infoSpy.mock.calls[0][0]);
    expect(logged).toContain('tool=list_accounts user=user-1 client=claude');
    expect(logged).toContain('outcome=ok');
    expect(logged).not.toContain('Corner Store');
  });
});
