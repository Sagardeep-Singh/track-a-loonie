import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { Coin } from '@/components/ui/coin';

export const metadata: Metadata = { title: 'Page not found | Track a Loonie' };

const NotFound = (): React.ReactElement => (
  <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
    <Coin level={0} size={96} />
    <h1 className="font-display mt-6 text-2xl font-semibold">This page isn&rsquo;t here</h1>
    <p className="text-ink-muted mt-2 max-w-sm text-sm">
      The link may be old, or the thing it pointed to was deleted.
    </p>
    <ButtonLink href="/dashboard" className="mt-5">
      Go to Overview
    </ButtonLink>
  </main>
);

export default NotFound;
