import Link from 'next/link';
import { Ring } from '@/components/ui/ring';
import { Section } from '@/components/ui/section';
import { overviewCategoryHref } from '@/lib/dashboard/drilldown';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { OverviewBudget } from '@/lib/services/overview';
import { budgetStatus, STATUS_BAR, STATUS_TEXT } from '@/lib/ui/budget-status';
import { ringFill } from '@/lib/ui/ring';

const ROWS = 8;

/** The Overview's budgets, the most used first. Every one past its limit is listed. */
export const BudgetList = ({
  budgets,
  month,
}: {
  budgets: OverviewBudget[];
  month: number;
}): React.ReactElement => {
  const overCount = budgets.filter((b) => Number(b.spent) > Number(b.limit)).length;
  const shown = budgets.slice(0, Math.max(ROWS, overCount));

  return (
    <Section
      title="Budgets, tightest first"
      aside={
        <Link
          href={`/budgets?month=${month}`}
          className="text-iris -my-3 shrink-0 py-3 text-sm font-semibold hover:underline"
        >
          {budgets.length > shown.length ? `All ${budgets.length} budgets` : 'All budgets'}
        </Link>
      }
    >
      {budgets.length === 0 ? (
        <p className="text-ink-muted pt-3 text-sm">
          No budgets for this month yet. Set one to see what&rsquo;s left in each category.
        </p>
      ) : (
        <ul>
          {shown.map((b) => {
            const limit = Number(b.limit);
            const spent = Number(b.spent);
            const status = budgetStatus(spent, limit);
            const share = limit > 0 ? spent / limit : spent > 0 ? 1 : 0;
            return (
              <li key={b.id} className="ledger-row">
                <Link
                  href={overviewCategoryHref(month, [b.categoryId])}
                  className="group grid min-h-14 grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-4 text-sm lg:min-h-12 xl:grid-cols-[28px_minmax(96px,1fr)_minmax(60px,1fr)_178px_116px]"
                >
                  <Ring share={share} status={status} />
                  <span className="truncate group-hover:underline">{b.categoryName}</span>
                  <span
                    aria-hidden="true"
                    className="bg-paper-sunk hidden h-[7px] overflow-hidden rounded-full xl:block"
                  >
                    <span
                      className={cn('block h-full', STATUS_BAR[status])}
                      style={{ width: `${ringFill(share)}%` }}
                    />
                  </span>
                  <span className="text-ink-muted hidden text-right font-mono xl:block">
                    {formatMoney(spent)} of {formatMoney(limit)}
                  </span>
                  <span className={cn('text-right font-mono font-semibold', STATUS_TEXT[status])}>
                    {formatMoney(Math.abs(limit - spent))} {status === 'over' ? 'over' : 'left'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
};
