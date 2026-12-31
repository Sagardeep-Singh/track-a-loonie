import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    oauthClient: { findUnique: vi.fn() },
    oauthConsent: { findMany: vi.fn(), findFirst: vi.fn(), deleteMany: vi.fn() },
    oauthAccessToken: { deleteMany: vi.fn() },
    oauthRefreshToken: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/db/prisma', () => ({ prisma: prismaMock }));

const { disconnectApp, getAppName, isConnectionActive, listConnectedApps, revokeAllApps } =
  await import('@/lib/services/connectedApps');
const { ServiceValidationError } = await import('@/lib/services/common');

const CLAUDE = 'https://claude.ai/client.json';

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation((fn: (tx: typeof prismaMock) => unknown) =>
    fn(prismaMock),
  );
});

const expectAllDeleted = (where: object): void => {
  for (const model of [
    prismaMock.oauthAccessToken,
    prismaMock.oauthRefreshToken,
    prismaMock.oauthConsent,
  ]) {
    expect(model.deleteMany).toHaveBeenCalledExactlyOnceWith({ where });
  }
};

describe('listConnectedApps', () => {
  it("returns the user's apps by name, falling back to the client id", async () => {
    const createdAt = new Date('2026-12-31T00:00:00Z');
    prismaMock.oauthConsent.findMany.mockResolvedValue([
      { id: 'c1', clientId: CLAUDE, createdAt, client: { name: 'Claude' } },
      { id: 'c2', clientId: 'other', createdAt, client: { name: null } },
    ]);

    await expect(listConnectedApps('user-1')).resolves.toEqual([
      { id: 'c1', name: 'Claude', connectedAt: '2026-12-31T00:00:00.000Z' },
      { id: 'c2', name: 'other', connectedAt: '2026-12-31T00:00:00.000Z' },
    ]);
    expect(prismaMock.oauthConsent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } }),
    );
  });
});

describe('getAppName', () => {
  it('is null for an unknown client', async () => {
    prismaMock.oauthClient.findUnique.mockResolvedValue(null);
    await expect(getAppName('nope')).resolves.toBeNull();
  });
});

describe('disconnectApp', () => {
  it("deletes that app's tokens and consent for this user only", async () => {
    prismaMock.oauthConsent.findFirst.mockResolvedValue({ clientId: CLAUDE });

    await disconnectApp('user-1', 'c1');

    expect(prismaMock.oauthConsent.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'c1', userId: 'user-1' } }),
    );
    expectAllDeleted({ userId: 'user-1', clientId: CLAUDE });
  });

  it("refuses another user's connection and deletes nothing", async () => {
    prismaMock.oauthConsent.findFirst.mockResolvedValue(null);

    await expect(disconnectApp('user-2', 'c1')).rejects.toThrow(ServiceValidationError);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});

describe('revokeAllApps', () => {
  it('deletes tokens and consents for every app', async () => {
    await revokeAllApps(prismaMock as never, 'user-1');
    expectAllDeleted({ userId: 'user-1' });
  });
});

describe('isConnectionActive', () => {
  it('follows whether a consent for that user and app exists', async () => {
    prismaMock.oauthConsent.findFirst.mockResolvedValueOnce({ id: 'c1' });
    await expect(isConnectionActive('user-1', CLAUDE)).resolves.toBe(true);
    expect(prismaMock.oauthConsent.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', clientId: CLAUDE } }),
    );

    prismaMock.oauthConsent.findFirst.mockResolvedValueOnce(null);
    await expect(isConnectionActive('user-1', CLAUDE)).resolves.toBe(false);
  });
});
