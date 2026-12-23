import { LineChart } from '@/components/ui/line-chart';
import { formatMoney } from '@/lib/format';
import type { HistoryPoint } from '@/lib/services/accountBalances';

/**
 * One account's (or net worth's) month-end balance as a single line. A
 * single series needs no legend: the surrounding card names it. Months with
 * no data yet are left blank rather than drawn as 0.
 */
export const BalanceLineChart = ({
  points,
  label,
}: {
  points: HistoryPoint[];
  /** accessible name, e.g. "TFSA balance by month" */
  label: string;
}): React.ReactElement =>
  points.every((p) => p.balance === null) ? (
    <p className="text-ink-muted py-10 text-center text-sm">No balance history yet.</p>
  ) : (
    <LineChart
      labels={points.map((p) => p.label)}
      series={[{ name: 'balance', color: 'var(--water)', values: points.map((p) => p.balance) }]}
      label={label}
      formatValue={formatMoney}
    />
  );
