import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendDueReminders } from '@/lib/services/reminders';
import { sendDueRenewalNotices } from '@/lib/services/renewalNotices';

/**
 * Constant-time compare with no length-revealing shortcut. Both sides are hashed
 * to a fixed 32 bytes first, which is what lets `timingSafeEqual` — it throws on
 * mismatched lengths — compare secrets of any length without an early return.
 */
const secretMatches = (provided: string, expected: string): boolean =>
  timingSafeEqual(
    createHash('sha256').update(provided).digest(),
    createHash('sha256').update(expected).digest(),
  );

/**
 * Called by Vercel Cron (see `vercel.json`), which sends
 * `Authorization: Bearer $CRON_SECRET`. There is no session here, so the secret is
 * the only gate — an unset secret fails closed with a 500 rather than leaving an
 * unauthenticated endpoint that can spam every user's devices.
 *
 * Push reminders and renewal notices share the one daily run, but a failure in
 * either must not stop the other.
 */
export const GET = async (request: Request): Promise<NextResponse> => {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json({ error: 'Cron is not configured' }, { status: 500 });
  }

  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  if (!secretMatches(provided, expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const [reminders, renewalNotices] = await Promise.allSettled([
    sendDueReminders(now),
    sendDueRenewalNotices(now),
  ]);
  const failures = [reminders, renewalNotices].filter((job) => job.status === 'rejected');
  for (const { reason } of failures) console.error('[cron] job failed', reason);

  // a missed renewal notice is a legal problem, so an unsent one fails the run visibly
  const unsentNotices = renewalNotices.status === 'fulfilled' && renewalNotices.value.failed > 0;

  return NextResponse.json(
    {
      reminders: reminders.status === 'fulfilled' ? reminders.value : null,
      renewalNotices: renewalNotices.status === 'fulfilled' ? renewalNotices.value : null,
    },
    { status: failures.length > 0 || unsentNotices ? 500 : 200 },
  );
};
