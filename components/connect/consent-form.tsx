'use client';

import { useActionState } from 'react';
import { answerConnectionAction } from '@/lib/auth/connect-actions';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';

export const ConsentForm = ({ oauthQuery }: { oauthQuery: string }): React.ReactElement => {
  const [error, formAction, pending] = useActionState(
    answerConnectionAction.bind(null, oauthQuery),
    undefined,
  );

  return (
    <form action={formAction} className="mt-6">
      {error && <FormError className="mb-4">{error}</FormError>}
      <div className="flex justify-end gap-2.5">
        <Button type="submit" name="answer" value="cancel" variant="secondary" disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" name="answer" value="connect" loading={pending}>
          Connect
        </Button>
      </div>
    </form>
  );
};
