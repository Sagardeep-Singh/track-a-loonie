'use client';

import { useActionState } from 'react';
import { Mail } from 'lucide-react';
import { requestPasswordResetAction } from '@/lib/auth/actions';
import { Button } from '@/components/ui/button';
import { FormError, Input, Label } from '@/components/ui/field';

export const ForgotPasswordForm = (): React.ReactElement => {
  const [error, formAction, pending] = useActionState(requestPasswordResetAction, undefined);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoFocus
          autoComplete="email"
          className="bg-paper-raised rounded-control"
          placeholder="you@example.com"
        />
      </div>
      {error && <FormError>{error}</FormError>}
      <Button type="submit" icon={Mail} loading={pending} className="mt-2 w-full py-3.5 text-base">
        Send reset link
      </Button>
    </form>
  );
};
