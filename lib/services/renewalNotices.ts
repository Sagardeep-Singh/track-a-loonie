import type { Prisma } from '@prisma/client';
import { isBillingEnabled } from '@/lib/billing/stripe';
import { prisma } from '@/lib/db/prisma';
import { EmailSendError, isEmailConfigured, sendEmail } from '@/lib/email/brevo';
import { buildRenewalNoticeEmail } from '@/lib/email/renewal-notice-email';
import { appBaseUrl } from '@/lib/http/appUrl';
import { supportEmail } from '@/lib/http/legal';
import { previewRenewal, syncSubscription } from '@/lib/services/billing';

/**
 * Yearly subscribers must be told 30 to 60 days before their plan renews
 * (BC's Business Practices and Consumer Protection Act). Starting at 45 leaves
 * two weeks of daily retries before a notice counts as late.
 */
const NOTICE_DAYS = 45;
const LATE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type RenewalNoticeSummary = {
  due: number;
  sent: number;
  /** of those due, how many were handled with under 30 days left */
  late: number;
  failed: number;
};

const renewingBy = (yearlyPriceIds: string[], now: Date): Prisma.SubscriptionWhereInput => ({
  stripePriceId: { in: yearlyPriceIds },
  status: { in: ['ACTIVE', 'PAST_DUE'] },
  cancelAtPeriodEnd: false,
  currentPeriodEnd: { lte: new Date(now.getTime() + NOTICE_DAYS * DAY_MS) },
});

const isNotified = (row: { currentPeriodEnd: Date; renewalNoticeFor: Date | null }): boolean =>
  row.renewalNoticeFor?.getTime() === row.currentPeriodEnd.getTime();

/**
 * The cron's renewal job. A notice is marked only once it's sent, so a failure
 * is retried the next day, right up to the renewal; an unknown outcome can send
 * a duplicate, which is better than a missed notice.
 */
export const sendDueRenewalNotices = async (now: Date): Promise<RenewalNoticeSummary> => {
  const summary: RenewalNoticeSummary = { due: 0, sent: 0, late: 0, failed: 0 };
  if (!isBillingEnabled() || !isEmailConfigured()) return summary;

  // retired prices still renew, so inactive ones count too
  const yearly = await prisma.planPrice.findMany({
    where: { interval: 'year' },
    select: { stripePriceId: true },
  });
  const where = renewingBy(
    yearly.map((price) => price.stripePriceId),
    now,
  );
  // A renewal date in the past means a missed webhook; the sync below fixes it.
  const candidates = await prisma.subscription.findMany({
    where,
    orderBy: { currentPeriodEnd: 'asc' },
  });

  for (const candidate of candidates.filter((row) => !isNotified(row))) {
    try {
      await syncSubscription(candidate.stripeSubscriptionId);
      const subscription = await prisma.subscription.findFirst({
        where: { ...where, id: candidate.id },
        include: { user: { select: { email: true } }, plan: { select: { name: true } } },
      });
      if (!subscription || isNotified(subscription) || subscription.currentPeriodEnd <= now) {
        continue;
      }

      summary.due += 1;
      const isLate = subscription.currentPeriodEnd.getTime() - now.getTime() < LATE_DAYS * DAY_MS;
      if (isLate) {
        summary.late += 1;
        console.warn(`[renewal-notice] late subscription=${subscription.id}`);
      }

      const { amountDue, currency } = await previewRenewal(subscription.stripeSubscriptionId);
      await sendEmail({
        to: subscription.user.email,
        ...buildRenewalNoticeEmail({
          appUrl: appBaseUrl(),
          planName: subscription.plan.name,
          renewsAt: subscription.currentPeriodEnd,
          amountDue,
          currency,
          supportEmail: supportEmail(),
        }),
      });
      summary.sent += 1;
      await prisma.subscription.updateMany({
        where: { id: subscription.id, stripeSubscriptionId: subscription.stripeSubscriptionId },
        data: { renewalNoticeFor: subscription.currentPeriodEnd },
      });
    } catch (error) {
      summary.failed += 1;
      // Only EmailSendError's message is known never to carry the address.
      const reason =
        error instanceof EmailSendError
          ? error.message
          : error instanceof Error
            ? error.name
            : 'UnknownError';
      console.error(`[renewal-notice] failed subscription=${candidate.id} error=${reason}`);
    }
  }

  return summary;
};
