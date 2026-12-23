import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { getServerAuthSession } from '@/lib/auth/session';
import { getSpendingTrends, type TrendsRange } from '@/lib/services/trends';
import { hasFeature } from '@/lib/services/entitlements';
import { UpgradePrompt } from '@/components/billing/upgrade-prompt';
import { ScreenHeader } from '@/components/nav/screen-header';
import { PeriodPopover } from '@/components/dashboard/period-popover';
import { RangeTabs } from '@/components/trends/range-tabs';
import { SpendingHeadline } from '@/components/trends/spending-headline';
import { SpendingLineChart } from '@/components/trends/spending-line-chart';
import { CategoryBreakdownBar } from '@/components/trends/category-breakdown-bar';
import { SpendingMovers } from '@/components/trends/spending-movers';
import { currentMonthNumber, daysElapsedInMonth } from '@/lib/format';
import { monthToRange, selectionMonth } from '@/lib/period-selection';
import { getStoredPeriod } from '@/lib/period-cookie';
import { getViewerTimeZone } from '@/lib/timezone-cookie';

const VALID_RANGES: TrendsRange[] = [3, 6, 12];

const DAY_MONTH_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
});
const DAY_MONTH_YEAR_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const MONTH_NAME_FORMAT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' });

const monthStartDate = (month: number): Date =>
  new Date(Date.UTC(Math.floor(month / 100), (month % 100) - 1, 1));

const parseRange = (value?: string): TrendsRange => {
  const n = Number(value);
  return VALID_RANGES.includes(n as TrendsRange) ? (n as TrendsRange) : 3;
};

const TrendsPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; range?: string }>;
}): Promise<React.ReactElement> => {
  const { month: monthParam, range: rangeParam } = await searchParams;
  const session = await getServerAuthSession();
  const userId = session!.user.id;
  if (!(await hasFeature(userId, 'trends'))) {
    return (
      <div className="animate-[fade-up_0.3s_ease-out]">
        <ScreenHeader title="Trends" description="How your spending moves across months." />
        <UpgradePrompt
          className="mt-6"
          title="Spending trends are part of Plus"
          description="See income and spending across 3, 6 or 12 months, which categories moved, and by how much."
        />
      </div>
    );
  }
  const timeZone = await getViewerTimeZone();
  const currentMonth = currentMonthNumber(timeZone);
  // No month in the URL: open on the period last picked on any screen.
  const month = monthParam
    ? Number(monthParam)
    : selectionMonth(await getStoredPeriod(), currentMonth);
  const range = parseRange(rangeParam);
  const data = await getSpendingTrends(userId, { month, range });

  const isEmpty = data.months.every((m) => m.income === 0 && m.expense === 0);

  const firstMonth = data.months[0]!.month;
  const lastMonth = data.months[data.months.length - 1]!.month;
  const lastMonthInProgress = lastMonth === currentMonth;
  const rangeStartLabel = DAY_MONTH_FORMAT.format(monthStartDate(firstMonth));
  const rangeEndDate = new Date(
    Date.UTC(
      Math.floor(lastMonth / 100),
      (lastMonth % 100) - 1,
      daysElapsedInMonth(lastMonth, timeZone),
    ),
  );
  const rangeEndLabel = DAY_MONTH_YEAR_FORMAT.format(rangeEndDate);
  const subtitle = lastMonthInProgress
    ? `${rangeStartLabel} to ${rangeEndLabel}, ${MONTH_NAME_FORMAT.format(monthStartDate(lastMonth))} still in progress`
    : `${rangeStartLabel} to ${rangeEndLabel}`;

  return (
    <div className="animate-[fade-up_0.3s_ease-out]">
      <ScreenHeader
        title="Trends"
        description={subtitle}
        periodSlot={<PeriodPopover month={month} basePath="/trends" />}
        actions={<RangeTabs range={range} month={month} />}
      />

      {isEmpty ? (
        <EmptyState
          title="Not enough history yet"
          description="Trends chart your months side by side. Import a few months of transactions, or try a wider range."
          action={<ButtonLink href="/import">Import CSV</ButtonLink>}
        />
      ) : (
        <div className="mt-6.5 grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
          <div className="flex min-w-0 flex-col gap-5">
            <div className="bg-paper-raised rounded-card p-5.5">
              <div className="mb-4.5 flex items-baseline justify-between">
                <h2 className="font-display text-section">Income and spending</h2>
              </div>
              <SpendingLineChart months={data.months} currentMonth={currentMonth} />
            </div>

            <div className="bg-paper-raised rounded-card p-5.5">
              <div className="mb-4.5 flex items-baseline justify-between">
                <h2 className="font-display text-section">By category</h2>
              </div>
              <CategoryBreakdownBar
                months={data.months}
                currentMonth={currentMonth}
                currentMonthElapsedDays={daysElapsedInMonth(currentMonth, timeZone)}
                categories={data.categories}
                breakdown={data.categoryBreakdown}
                uncategorizedCount={data.uncategorizedCount}
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <div className="bg-paper-raised rounded-card p-5.5">
              <SpendingHeadline headline={data.headline} />
            </div>

            <div className="bg-paper-raised rounded-card p-5.5">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 className="font-display text-section">Biggest changes</h2>
                <span className="text-ink-muted text-xs">
                  {data.headline.currentRangeLabel} against {data.headline.priorRangeLabel}
                </span>
              </div>
              <SpendingMovers
                movers={data.movers}
                from={monthToRange(firstMonth).from}
                to={monthToRange(lastMonth).to}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TrendsPage;
