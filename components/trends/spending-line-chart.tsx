import { LineChart } from '@/components/ui/line-chart';
import { formatMoney } from '@/lib/format';
import type { TrendsMonth } from '@/lib/services/trends';

/**
 * Income and spending across the selected range on one dollar scale, in the
 * same In/Out colors Overview uses.
 */
export const SpendingLineChart = ({
  months,
  currentMonth,
}: {
  months: TrendsMonth[];
  /** the viewer's current YYYYMM, resolved on the server */
  currentMonth: number;
}): React.ReactElement => {
  const isEmpty = months.every((m) => m.income === 0 && m.expense === 0);
  const partial = months.find((m) => m.month === currentMonth);

  return (
    <div>
      <div className="mb-3.5 flex items-center gap-4">
        <span className="text-ink-muted flex items-center gap-1.5 text-xs">
          <span className="bg-sky inline-block size-2.5 rounded-full" /> In
        </span>
        <span className="text-ink-muted flex items-center gap-1.5 text-xs">
          <span className="bg-rose inline-block size-2.5 rounded-full" /> Out
        </span>
      </div>
      {isEmpty ? (
        <p className="text-ink-muted py-10 text-center text-sm">No transactions in this range.</p>
      ) : (
        <LineChart
          // "*" for the month in progress; the bar chart below spells it out
          labels={months.map((m) => (m === partial ? `${m.label}*` : m.label))}
          series={[
            { name: 'in', color: 'var(--sky)', values: months.map((m) => m.income) },
            { name: 'out', color: 'var(--rose)', values: months.map((m) => m.expense) },
          ]}
          label="Income and spending by month"
          formatValue={formatMoney}
          smooth
        />
      )}
    </div>
  );
};
