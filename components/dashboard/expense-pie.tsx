import Link from 'next/link';
import { overviewCategoryHref } from '@/lib/dashboard/drilldown';
import type { OverviewExpenseSlice } from '@/lib/services/overview';
import { formatMoney } from '@/lib/format';
import { assignCategoryColors, REMAINDER_LABEL } from '@/lib/ui/category-color';

const NEUTRAL_COLOR = 'var(--ink-muted)';
const isNeutral = (name: string): boolean => name === REMAINDER_LABEL || name === 'Uncategorized';

const BOX = 152;
const RADIUS = 64;
const STROKE = 20;
const CENTER = BOX / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const GAP = 3;

export const ExpensePie = ({
  slices,
  total,
  month,
}: {
  slices: OverviewExpenseSlice[];
  total: string;
  month: number;
}): React.ReactElement => {
  if (slices.length === 0) {
    return <p className="text-ink-muted text-sm">No expenses logged yet this month.</p>;
  }

  const colors = assignCategoryColors(
    slices.map((s) => s.categoryName).filter((name) => !isNeutral(name)),
  );
  const arcs = slices.reduce<
    Array<OverviewExpenseSlice & { length: number; offset: number; color: string }>
  >((acc, slice) => {
    const cumulative = acc.reduce((sum, a) => sum + CIRCUMFERENCE * a.fraction, 0);
    const rawLength = CIRCUMFERENCE * slice.fraction;
    const length = Math.max(rawLength - GAP, 0);
    const color = colors.get(slice.categoryName) ?? NEUTRAL_COLOR;
    return [...acc, { ...slice, length, offset: -cumulative, color }];
  }, []);

  return (
    <div className="flex flex-col items-center gap-6.5 sm:flex-row">
      <svg
        width={BOX}
        height={BOX}
        viewBox={`0 0 ${BOX} ${BOX}`}
        role="img"
        aria-label={`Expense breakdown by category, total ${formatMoney(total)}`}
        className="shrink-0"
      >
        {/* Arcs are a mouse shortcut to the same links as the legend, so
            they stay out of the tab order and the accessibility tree. */}
        {arcs.map((a) => (
          <Link
            key={a.categoryId ?? a.categoryName}
            href={overviewCategoryHref(month, a.categoryIds)}
            tabIndex={-1}
            aria-hidden
            className="cursor-pointer transition-opacity hover:opacity-80"
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke={a.color}
              strokeWidth={STROKE}
              strokeDasharray={`${a.length} ${CIRCUMFERENCE - a.length}`}
              strokeDashoffset={a.offset}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            >
              <title>{`${a.categoryName}: ${formatMoney(a.amount)} (${Math.round(a.fraction * 100)}%)`}</title>
            </circle>
          </Link>
        ))}
      </svg>
      {/* Doubles as the accessible table view: every slice's name, share, and
          amount is plain text, never color-only. */}
      <ul className="-mx-2 w-full min-w-0 flex-1">
        {arcs.map((a) => (
          <li key={a.categoryId ?? a.categoryName}>
            <Link
              href={overviewCategoryHref(month, a.categoryIds)}
              className="hover:bg-paper-raised flex items-center justify-between gap-3 rounded-lg px-2 py-1 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: a.color }}
                />
                <span className="text-ink truncate">{a.categoryName}</span>
              </span>
              <span className="text-ink-muted shrink-0 font-mono tabular-nums">
                {formatMoney(a.amount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};
