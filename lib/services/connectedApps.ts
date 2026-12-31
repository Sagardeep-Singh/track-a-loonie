import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import { ServiceValidationError } from '@/lib/services/common';

/**
 * Apps (Claude) a user connected through /api/mcp. Better Auth writes these
 * rows; a consent row is what counts as "connected".
 */

export type FrontendConnectedApp = {
  id: string;
  name: string;
  connectedAt: string;
};

export const listConnectedApps = async (userId: string): Promise<FrontendConnectedApp[]> => {
  const consents = await prisma.oauthConsent.findMany({
    where: { userId },
    distinct: ['clientId'],
    orderBy: { createdAt: 'asc' },
    select: { id: true, clientId: true, createdAt: true, client: { select: { name: true } } },
  });
  return consents.map((c) => ({
    id: c.id,
    name: c.client.name ?? c.clientId,
    connectedAt: c.createdAt.toISOString(),
  }));
};

/** The published name of an app asking to connect; null when it isn't known. */
export const getAppName = async (clientId: string): Promise<string | null> => {
  const client = await prisma.oauthClient.findUnique({
    where: { clientId },
    select: { name: true },
  });
  return client?.name ?? null;
};

/**
 * Deletes the tokens along with the consent: a refresh token keeps working
 * after its consent, or the session it came from, is gone.
 */
const revokeApps = async (
  tx: Prisma.TransactionClient,
  where: { userId: string; clientId?: string },
): Promise<void> => {
  await tx.oauthAccessToken.deleteMany({ where });
  await tx.oauthRefreshToken.deleteMany({ where });
  await tx.oauthConsent.deleteMany({ where });
};

export const disconnectApp = async (userId: string, id: string): Promise<void> => {
  const consent = await prisma.oauthConsent.findFirst({
    where: { id, userId },
    select: { clientId: true },
  });
  if (!consent) {
    throw new ServiceValidationError('Connected app not found');
  }
  await prisma.$transaction((tx) => revokeApps(tx, { userId, clientId: consent.clientId }));
};

export const revokeAllApps = (tx: Prisma.TransactionClient, userId: string): Promise<void> =>
  revokeApps(tx, { userId });

/**
 * Checked on every tool call: a signed access token stays valid for up to 15
 * minutes after the app was disconnected.
 */
export const isConnectionActive = async (userId: string, clientId: string): Promise<boolean> =>
  (await prisma.oauthConsent.findFirst({
    where: { userId, clientId },
    select: { id: true },
  })) !== null;
