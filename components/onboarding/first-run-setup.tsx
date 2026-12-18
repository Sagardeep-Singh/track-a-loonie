'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { postJSON } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

const Step = ({
  number,
  done,
  title,
  children,
}: {
  number: number;
  done: boolean;
  title: string;
  children?: React.ReactNode;
}): React.ReactElement => (
  <li className="border-line flex gap-4 border-t py-5 first:border-t-0 first:pt-0 last:pb-0">
    <span
      aria-hidden="true"
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
        done ? 'bg-iris text-paper-raised' : 'bg-paper-sunk text-ink-muted',
      )}
    >
      {done ? <Check size={16} /> : number}
    </span>
    <div className="min-w-0 flex-1">
      <h3 className={cn('text-sm font-semibold', done ? 'text-ink-muted' : 'text-ink')}>
        {title}
        {done && <span className="sr-only"> (done)</span>}
      </h3>
      {!done && children}
    </div>
  </li>
);

/**
 * The dashboard's empty state for a new user: sign-ups start with no accounts
 * and no categories, so this walks them to a first transaction in order.
 */
export const FirstRunSetup = ({
  hasAccount,
  hasCategories,
}: {
  hasAccount: boolean;
  hasCategories: boolean;
}): React.ReactElement => {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addStarterCategories = async (): Promise<void> => {
    setError(null);
    setPending(true);
    const res = await postJSON<{ created: number }>('/api/categories/starter');
    setPending(false);
    if (!res.ok) {
      setError('Could not add the starter categories. Try again.');
      return;
    }
    router.refresh();
  };

  return (
    <section
      aria-labelledby="first-run-setup-title"
      className="border-line bg-paper-raised mt-6.5 rounded-[20px] border p-6.5 lg:p-8"
    >
      <h2 id="first-run-setup-title" className="font-display text-xl font-semibold">
        Get set up
      </h2>
      <p className="text-ink-muted mt-1.5 max-w-[520px] text-sm leading-relaxed text-pretty">
        Three quick steps and your dashboard starts filling in.
      </p>
      <ol className="mt-6">
        <Step number={1} done={hasAccount} title="Add an account">
          <p className="text-ink-muted mt-1 text-sm">
            Add the account your money moves through, like checking or a credit card.
          </p>
          <Link
            href="/accounts"
            className="bg-iris text-paper-raised mt-3 inline-flex rounded-full px-4 py-2 text-sm font-semibold"
          >
            Add an account
          </Link>
        </Step>
        <Step number={2} done={hasCategories} title="Add categories">
          <p className="text-ink-muted mt-1 text-sm">
            Start with Groceries, Rent, Utilities, Transport, Dining, Income and Other, with rules
            that sort common payees for you. You can rename or remove any of them later.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              loading={pending}
              onClick={addStarterCategories}
            >
              Add starter categories
            </Button>
            <Link href="/categories" className="text-iris text-sm hover:underline">
              Make my own
            </Link>
          </div>
          {error && (
            <p role="alert" className="text-rose mt-2 text-sm">
              {error}
            </p>
          )}
        </Step>
        <Step number={3} done={false} title="Bring in your transactions">
          {hasAccount ? (
            <div className="mt-3 flex flex-wrap gap-2.5">
              <Link
                href="/import"
                className="bg-iris text-paper-raised rounded-full px-4 py-2 text-sm font-semibold"
              >
                Import CSV
              </Link>
              <Link
                href="?overlay=add"
                className="border-line text-ink rounded-full border px-4 py-2 text-sm"
              >
                Add manually
              </Link>
            </div>
          ) : (
            <p className="text-ink-muted mt-1 text-sm">
              Import a bank statement or add a transaction once you have an account.
            </p>
          )}
        </Step>
      </ol>
    </section>
  );
};
