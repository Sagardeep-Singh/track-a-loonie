import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock, billingMock, sendEmail } = vi.hoisted(() => ({
  prismaMock: {
    planPrice: { findMany: vi.fn() },
    subscription: { findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  },
  billingMock: { syncSubscription: vi.fn(), previewRenewal: vi.fn() },
  sendEmail: vi.fn(),
}));

vi.mock('@/lib/db/prisma', () => ({ prisma: prismaMock }));
vi.mock('@/lib/services/billing', () => billingMock);
vi.mock('@/lib/email/brevo', () => ({
  EmailSendError: class EmailSendError extends Error {},
  isEmailConfigured: () => !!process.env.BREVO_API_KEY,
  sendEmail,
}));

const { sendDueRenewalNotices } = await import('@/lib/services/renewalNotices');
const { EmailSendError } = await import('@/lib/email/brevo');

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-03-10T13:00:00.000Z');
const inDays = (days: number): Date => new Date(NOW.getTime() + days * DAY);

const row = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  stripeSubscriptionId: `stripe-${id}`,
  currentPeriodEnd: inDays(45),
  renewalNoticeFor: null,
  user: { email: `${id}@example.com` },
  plan: { name: 'Plus' },
  ...overrides,
});

/** The rows as mirrored before the sync, and as they read after it. */
const seed = (
  before: ReturnType<typeof row>[],
  after: (ReturnType<typeof row> | null)[] = before,
) => {
  prismaMock.subscription.findMany.mockResolvedValue(before);
  for (const value of after) prismaMock.subscription.findFirst.mockResolvedValueOnce(value);
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_123');
  vi.stubEnv('BREVO_API_KEY', 'key');
  vi.stubEnv('BETTER_AUTH_URL', 'https://app.example');
  prismaMock.planPrice.findMany.mockResolvedValue([{ stripePriceId: 'price_year' }]);
  billingMock.previewRenewal.mockResolvedValue({ amountDue: 4999, currency: 'cad' });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('sendDueRenewalNotices', () => {
  it('looks only at yearly plans that will renew within 45 days, retired prices included', async () => {
    seed([]);
    await sendDueRenewalNotices(NOW);
    expect(prismaMock.planPrice.findMany).toHaveBeenCalledWith({
      where: { interval: 'year' },
      select: { stripePriceId: true },
    });
    expect(prismaMock.subscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          stripePriceId: { in: ['price_year'] },
          status: { in: ['ACTIVE', 'PAST_DUE'] },
          cancelAtPeriodEnd: false,
          currentPeriodEnd: { lte: inDays(45) },
        },
      }),
    );
  });

  it("syncs with Stripe, emails Stripe's amount, then marks this renewal as notified", async () => {
    seed([row('a')]);
    expect(await sendDueRenewalNotices(NOW)).toEqual({ due: 1, sent: 1, late: 0, failed: 0 });
    expect(billingMock.syncSubscription).toHaveBeenCalledWith('stripe-a');
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'a@example.com',
        text: expect.stringContaining('C$49.99'),
      }),
    );
    expect(prismaMock.subscription.updateMany).toHaveBeenCalledWith({
      where: { id: 'a', stripeSubscriptionId: 'stripe-a' },
      data: { renewalNoticeFor: inDays(45) },
    });
  });

  it('skips a renewal already notified, but not the next one', async () => {
    const nextYear = row('next', { renewalNoticeFor: inDays(45 - 365) });
    seed([row('done', { renewalNoticeFor: inDays(45) }), nextYear], [nextYear]);
    expect(await sendDueRenewalNotices(NOW)).toMatchObject({ due: 1, sent: 1 });
    expect(billingMock.syncSubscription).toHaveBeenCalledTimes(1);
    expect(billingMock.syncSubscription).toHaveBeenCalledWith('stripe-next');
  });

  it.each([
    ['no longer renewing yearly', null],
    ['notified by another run', row('a', { renewalNoticeFor: inDays(45) })],
    ['already past its renewal', row('a', { currentPeriodEnd: inDays(-1) })],
  ])('sends nothing when the sync shows it is %s', async (_, after) => {
    seed([row('a')], [after]);
    expect(await sendDueRenewalNotices(NOW)).toEqual({ due: 0, sent: 0, late: 0, failed: 0 });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it.each([
    [30, 0],
    [29, 1],
    [1, 1],
  ])('still sends with %i days left and counts late as %i', async (days, late) => {
    seed([row('a', { currentPeriodEnd: inDays(days) })]);
    expect(await sendDueRenewalNotices(NOW)).toEqual({ due: 1, sent: 1, late, failed: 0 });
  });

  it('leaves a failed send unmarked, carries on, and never logs the address', async () => {
    seed([row('a'), row('b')]);
    sendEmail.mockRejectedValueOnce(new Error('could not reach a@example.com'));
    expect(await sendDueRenewalNotices(NOW)).toEqual({ due: 2, sent: 1, late: 0, failed: 1 });
    expect(prismaMock.subscription.updateMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.subscription.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'b', stripeSubscriptionId: 'stripe-b' } }),
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('@');
  });

  it("logs Brevo's reason when it refuses a notice", async () => {
    seed([row('a')]);
    sendEmail.mockRejectedValueOnce(new EmailSendError('brevo responded 401'));
    await sendDueRenewalNotices(NOW);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('brevo responded 401'));
  });

  it.each([
    ['the sync', billingMock.syncSubscription],
    ['the price check', billingMock.previewRenewal],
  ])('carries on to the next subscriber when %s fails', async (_, call) => {
    seed([row('a'), row('b')], call === billingMock.syncSubscription ? [row('b')] : undefined);
    call.mockRejectedValueOnce(new Error('stripe down'));
    expect(await sendDueRenewalNotices(NOW)).toMatchObject({ sent: 1, failed: 1 });
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'b@example.com' }));
  });

  it.each(['STRIPE_SECRET_KEY', 'BREVO_API_KEY'])('does nothing without %s', async (key) => {
    vi.stubEnv(key, '');
    expect(await sendDueRenewalNotices(NOW)).toEqual({ due: 0, sent: 0, late: 0, failed: 0 });
    expect(prismaMock.subscription.findMany).not.toHaveBeenCalled();
  });
});
