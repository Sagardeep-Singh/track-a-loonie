import Link from 'next/link';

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
      Every transaction belongs to an account, like a checking account or a credit card.
      Balance-only accounts don&apos;t take transactions.
    </p>
    <Link
      href="/accounts"
      className="bg-iris text-paper-raised mt-4 inline-flex rounded-full px-5 py-2.5 text-sm font-semibold"
    >
      Add an account
    </Link>
  </div>
);
