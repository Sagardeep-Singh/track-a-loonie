import { ButtonLink } from '@/components/ui/button';

/**
 * Shown wherever a transaction needs an account and the user has none that
 * takes transactions (none at all, or only balance-tracked ones), so they get
 * a way forward instead of an empty Account dropdown. Leaving for /accounts
 * drops `?overlay=add`, which closes the drawer or sheet it sits in.
 */
export const NoAccountsNotice = (): React.ReactElement => (
  <div className="text-center" data-testid="no-accounts-notice">
    <h2 className="text-ink text-base font-semibold">Add an account first</h2>
    <p className="text-ink-muted mx-auto mt-1.5 max-w-[360px] text-sm leading-relaxed text-pretty">
      Every transaction belongs to an account, like a chequing account or a credit card.
      Balance-only accounts don&apos;t take transactions.
    </p>
    <ButtonLink href="/accounts" className="mt-4">
      Add an account
    </ButtonLink>
  </div>
);
