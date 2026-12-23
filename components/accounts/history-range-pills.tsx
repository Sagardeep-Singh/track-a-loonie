'use client';

import Link from 'next/link';
import { usePlan } from '@/components/billing/plan-provider';
import { allowedHistoryRanges, type HistoryRange } from '@/lib/account-history';
import { TAB_TRACK, tabClass } from '@/lib/ui/choice';

export const RANGE_LABELS: Record<HistoryRange, string> = { 6: '6M', 12: '1Y', 24: '2Y' };

/** Range switcher for the balance charts; a link per range so the server
 * page re-renders with `?range=` and the choice is shareable. Ranges past the
 * plan's history window aren't offered; the services clamp them too. */
export const HistoryRangePills = ({
  basePath,
  range,
}: {
  basePath: string;
  range: HistoryRange;
}): React.ReactElement => {
  const { historyMonths } = usePlan().entitlements;
  return (
    <nav aria-label="Chart range" className={TAB_TRACK}>
      {allowedHistoryRanges(historyMonths).map((r) => (
        <Link
          key={r}
          href={`${basePath}?range=${r}`}
          scroll={false}
          aria-current={r === range ? 'page' : undefined}
          className={tabClass(r === range)}
        >
          {RANGE_LABELS[r]}
        </Link>
      ))}
    </nav>
  );
};
