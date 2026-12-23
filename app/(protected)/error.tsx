'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Coin } from '@/components/ui/coin';

const ProtectedError = ({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}): React.ReactElement => {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="flex flex-col items-center px-5 py-20 text-center">
      <Coin level={0} size={96} />
      <h1 className="font-display mt-6 text-2xl font-semibold">This screen didn&rsquo;t load</h1>
      <p className="text-ink-muted mt-2 max-w-sm text-sm">
        Your data is safe. Try again, and if it keeps happening, come back in a few minutes.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <Button type="button" onClick={retry}>
          Try again
        </Button>
        <ButtonLink href="/dashboard" variant="secondary">
          Go to Overview
        </ButtonLink>
      </div>
    </div>
  );
};

export default ProtectedError;
