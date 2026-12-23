import Link from 'next/link';
import { Coin } from '@/components/ui/coin';
import { overviewCategoryHref } from '@/lib/dashboard/drilldown';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { OverviewBudget } from '@/lib/services/overview';
import { budgetStatus, STATUS_TEXT } from '@/lib/ui/budget-status';

const ROWS = 6;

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
    <section className="border-line bg-paper-raised rounded-2xl border p-5.5">
      <div className="mb-2 flex items-baseline justify-between gap-2.5">
        <h2 className="font-display text-base font-semibold">Budgets</h2>
        <Link
          href={`/budgets?month=${month}`}
          className="text-iris -my-3 py-3 text-sm font-semibold"
        >
          {budgets.length > shown.length ? `See all ${budgets.length}` : 'See budgets'}
        </Link>
      </div>
      {budgets.length === 0 ? (
        <p className="text-ink-muted text-sm">
          No budgets for this month yet. Set one to see what&rsquo;s left in each category.
        </p>
      ) : (
        <ul className="-mx-2">
          {shown.map((b) => {
            const limit = Number(b.limit);
            const left = limit - Number(b.spent);
            const status = budgetStatus(Number(b.spent), limit);
            return (
              <li key={b.id}>
                <Link
                  href={overviewCategoryHref(month, [b.categoryId])}
                  className="hover:bg-paper flex items-center gap-3 rounded-[10px] px-2 py-2"
                >
                  <Coin level={limit > 0 ? left / limit : 0} over={status === 'over'} size={36} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {b.categoryName}
                  </span>
                  <span className="shrink-0 text-right">
                    <span
                      className={cn('block font-mono text-sm font-semibold', STATUS_TEXT[status])}
                    >
                      {formatMoney(Math.abs(left))} {left < 0 ? 'over' : 'left'}
                    </span>
                    <span className="text-ink-muted block text-xs">of {formatMoney(limit)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
