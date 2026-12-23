import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { WifiOff } from 'lucide-react';

export const metadata: Metadata = { title: 'Offline | Track a Loonie' };

/**
 * The service worker's navigation fallback. Lives outside `(protected)` on
 * purpose: it's precached and served with no network, so it must render without a
 * session — and it deliberately shows no data of any kind.
 */
const OfflinePage = (): React.ReactElement => (
  <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
    <WifiOff className="text-ink-muted size-8" aria-hidden />
    <h1 className="font-display text-xl font-semibold">You&rsquo;re offline</h1>
    <p className="text-ink-muted max-w-sm text-sm">
      Track a Loonie needs a connection to show your accounts and transactions. Reconnect and try
      again. Nothing you&rsquo;ve already saved is lost.
    </p>
    <ButtonLink href="/dashboard" variant="secondary">
      Try again
    </ButtonLink>
  </main>
);

export default OfflinePage;
