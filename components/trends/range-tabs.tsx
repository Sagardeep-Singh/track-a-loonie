import Link from 'next/link';
import type { TrendsRange } from '@/lib/services/trends';
import { TAB_TRACK, tabClass } from '@/lib/ui/choice';
import { cn } from '@/lib/cn';

const RANGES: TrendsRange[] = [3, 6, 12];

/** How many months Trends looks back from the picked month. */
export const RangeTabs = ({
  range,
  month,
}: {
  range: TrendsRange;
  month: number;
}): React.ReactElement => (
  <nav aria-label="Months shown" className={cn(TAB_TRACK, 'mt-4 w-full sm:w-auto lg:mt-0')}>
    {RANGES.map((r) => (
      <Link
        key={r}
        href={`/trends?${new URLSearchParams({ month: String(month), range: String(r) }).toString()}`}
        aria-current={r === range ? 'page' : undefined}
        className={cn(tabClass(r === range), 'flex-1 whitespace-nowrap')}
      >
        {r} months
      </Link>
    ))}
  </nav>
);
