import Link from 'next/link';
import { Check } from 'lucide-react';
import { Money } from '@/components/ui/money';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { BudgetComparison } from '@/lib/services/budgetComparison';
import { transactionDetailHref } from '@/lib/transactions/transaction-filters';
import type { TotalsInclusion, TransactionSummary } from '@/lib/transactions/transaction-summary';

const Stat = ({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}): React.ReactElement => (
  <div
    className={cn(
      'flex min-w-0 flex-col gap-1 px-1.5 first:pl-0 last:pr-0 min-[375px]:px-2.5 lg:px-6',
      className,
    )}
  >
    <dt className="text-ink-muted text-xs font-semibold">{label}</dt>
    <dd className="text-xs break-all min-[375px]:text-sm lg:text-lg">{children}</dd>
  </div>
);

/** Why Budgets shows a different number for this category and month. */
const BudgetNote = ({
  comparison,
  showIncome,
}: {
  comparison: BudgetComparison;
  showIncome: boolean;
}): React.ReactElement => (
  <div
    data-testid="budget-comparison"
    className="border-line text-ink-muted mt-3 border-t pt-2.5 text-xs leading-normal"
  >
    <p className="text-ink font-semibold">
      Budgets counts {formatMoney(comparison.spent)} as spent here
    </p>
    <ul className="mt-1 flex flex-col gap-1">
      {comparison.spreadPayments.map((p) => (
        <li key={p.transactionId}>
          <Link
            href={transactionDetailHref(p.date, p.transactionId)}
            className="text-iris font-semibold hover:underline"
          >
            {p.payee ?? 'A payment'}
          </Link>{' '}
          is spread over {p.months} months, so {formatMoney(p.counted)} of {formatMoney(p.amount)}{' '}
          counts this month.
        </li>
      ))}
      {Number(comparison.transfersCounted) > 0 && (
        <li>
          {formatMoney(comparison.transfersCounted)} moved to accounts outside your budget counts as
          spending.
        </li>
      )}
      {Number(comparison.outsideBudget) > 0 && (
        <li>
          {formatMoney(comparison.outsideBudget)} paid from accounts outside your budget isn&apos;t
          counted.
        </li>
      )}
      {Number(comparison.reimbursed) > 0 && (
        <li>
          {formatMoney(comparison.reimbursed)} was paid back this month, so it isn&apos;t counted.
        </li>
      )}
      {showIncome && (
        <li>{formatMoney(comparison.otherIncome)} coming in doesn&apos;t lower what you spent.</li>
      )}
    </ul>
  </div>
);

/** Period totals for the transactions list. In/Out/Net sit in their own
 * columns so they read at a glance. Transfers get a toggle to
 * include/exclude them. Reimbursement income is ordinary income by default;
 * with the expense-month setting its linked part is kept out, on its own
 * quieter line. */
export const TransactionTotals = ({
  summary,
  inclusion,
  onInclusionChange,
  budgetComparison = null,
  className,
}: {
  summary: TransactionSummary;
  inclusion: TotalsInclusion;
  onInclusionChange: (inclusion: TotalsInclusion) => void;
  /** shown only when it differs from the totals above */
  budgetComparison?: BudgetComparison | null;
  className?: string;
}): React.ReactElement => {
  const toggles = (
    [{ key: 'transfers', label: 'Transfers', value: summary.transfers }] as const
  ).filter((item) => item.value > 0);
  // a filter on Out hides the income, so there's nothing to explain
  const showIncome = summary.credit > 0 && Number(budgetComparison?.otherIncome ?? 0) > 0;
  const excluded = summary.reimbursementIncome > 0;

  return (
    <section
      data-testid="transaction-totals"
      aria-label="Transaction totals"
      className={cn('bg-paper-raised rounded-card px-4 py-3.5 lg:px-6 lg:py-4', className)}
    >
      <p className="text-ink-muted text-xs font-medium">
        {summary.count} transaction{summary.count === 1 ? '' : 's'}
      </p>
      <dl className="divide-line mt-2.5 grid grid-cols-3 divide-x">
        <Stat label="In">
          <Money value={summary.credit} tone="income" />
        </Stat>
        <Stat label="Out">
          <Money value={summary.debit} tone="expense" />
        </Stat>
        <Stat label="Net">
          <Money
            value={summary.net}
            tone={summary.net >= 0 ? 'income' : 'expense'}
            className="font-semibold"
          />
        </Stat>
      </dl>
      {(toggles.length > 0 || excluded) && (
        <div className="border-line text-ink-muted mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t pt-2.5 text-xs">
          {toggles.length > 0 && (
            <div
              role="group"
              aria-label="Also count in totals"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span className="mr-0.5">Also count</span>
              {toggles.map((item) => {
                const on = inclusion[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={on}
                    title={
                      on
                        ? `Exclude ${item.label.toLowerCase()}`
                        : `Include ${item.label.toLowerCase()}`
                    }
                    onClick={() => onInclusionChange({ ...inclusion, [item.key]: !on })}
                    className={cn(
                      'rounded-control flex min-h-11 cursor-pointer items-center gap-1.5 border px-2.5 transition-colors lg:min-h-8',
                      on
                        ? 'border-iris bg-iris-soft text-iris'
                        : 'border-line text-ink-muted hover:text-ink',
                    )}
                  >
                    {on && <Check size={13} aria-hidden="true" />}
                    {item.label}
                    <Money value={item.value} tone="neutral" className="text-inherit" />
                  </button>
                );
              })}
            </div>
          )}
          {excluded && (
            <span className="flex items-baseline gap-1.5">
              Reimbursements, not counted
              <Money
                value={summary.reimbursementIncome}
                tone="neutral"
                className="text-ink-muted"
              />
            </span>
          )}
        </div>
      )}
      {budgetComparison &&
        (Number(budgetComparison.spent).toFixed(2) !== summary.debit.toFixed(2) || showIncome) && (
          <BudgetNote comparison={budgetComparison} showIncome={showIncome} />
        )}
    </section>
  );
};
