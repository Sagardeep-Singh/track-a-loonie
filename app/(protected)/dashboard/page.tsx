import Link from 'next/link';
import { getServerAuthSession } from '@/lib/auth/session';
import { getOverviewData, type OverviewDayBar } from '@/lib/services/overview';
import { ScreenHeader } from '@/components/nav/screen-header';
import { ButtonLink } from '@/components/ui/button';
import { Coin } from '@/components/ui/coin';
import { AddTransactionLink } from '@/components/transactions/add-transaction-link';
import { MobileActionBar } from '@/components/nav/mobile-action-bar';
import { BudgetList } from '@/components/dashboard/budget-list';
import { MonthHero } from '@/components/dashboard/month-hero';
import { BudgetModeCookieSync } from '@/components/budgets/budget-mode-cookie-sync';
import { PeriodPopover } from '@/components/dashboard/period-popover';
import { ExpensePie } from '@/components/dashboard/expense-pie';
import { DayPanel } from '@/components/dashboard/day-panel';
import { SpreadNote } from '@/components/dashboard/spread-note';
import { getByDayBars } from '@/lib/dashboard/day-bars';
import { cn } from '@/lib/cn';
import { getStoredPeriod } from '@/lib/period-cookie';
import { getBudgetSettings, getZbbOverview } from '@/lib/services/zeroBased';
import {
  ZbbAllocationCard,
  ZbbHealthCard,
  ZbbHeroCard,
  ZbbSuggestionsCard,
} from '@/components/dashboard/zero-based-overview';
import { selectionMonth } from '@/lib/period-selection';
import { getSetupStatus } from '@/lib/services/defaults';
import { Intro } from '@/components/onboarding/intro';
import { FirstRunSetup } from '@/components/onboarding/first-run-setup';
import { formatMoney } from '@/lib/format';

const RANGE_MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });

const monthRangeLabel = (month: number): string => {
  const year = Math.floor(month / 100);
  const monthIndex = (month % 100) - 1;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const label = RANGE_MONTH.format(new Date(Date.UTC(year, monthIndex, 1)));
  return `${label} 1 to ${daysInMonth}, ${year}`;
};

const currentMonthNum = (): number => {
  const now = new Date();
  return now.getUTCFullYear() * 100 + (now.getUTCMonth() + 1);
};

const DashboardPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; month?: string }>;
}): Promise<React.ReactElement> => {
  const { day, month } = await searchParams;
  const session = await getServerAuthSession();
  const userId = session!.user.id;
  // No month in the URL: open on the period last picked on any screen.
  const storedMonth = month
    ? undefined
    : selectionMonth(await getStoredPeriod(), currentMonthNum());
  const [data, budgetSettings, setup] = await Promise.all([
    getOverviewData(userId, {
      day: day ? Number(day) : undefined,
      month: month ? Number(month) : storedMonth,
    }),
    getBudgetSettings(userId),
    getSetupStatus(userId),
  ]);
  // zero-based mode swaps the limits hero and budget rings for its own cards
  // (category rings on desktop); months before zero-based started fall back
  // to the limits layout
  const zbb =
    budgetSettings.mode === 'ZERO_BASED' &&
    budgetSettings.zbbStartMonth !== null &&
    data.month >= budgetSettings.zbbStartMonth
      ? await getZbbOverview(userId, data.month)
      : null;
  const monthShort = RANGE_MONTH.format(
    new Date(Date.UTC(Math.floor(data.month / 100), (data.month % 100) - 1, 1)),
  );
  const { hero, budgets, expenseBreakdown, dayBars, selectedDay, triage, cycleCard } = data;

  const dayHref = (d: number): string =>
    month ? `/dashboard?month=${month}&day=${d}` : `/dashboard?day=${d}`;

  const maxBar = Math.max(1, ...dayBars.flatMap((d) => [d.income, d.expense]));
  const barScale = (amount: number): number => Math.round((amount / maxBar) * 100);

  const byDayBars = (
    bars: OverviewDayBar[],
    className: string,
    mode: 'week' | 'month',
  ): React.ReactElement => (
    <div className={className}>
      <div className="flex h-[120px] items-end gap-1">
        {bars.map((d) => {
          const isSelected = d.day === selectedDay.day;
          return (
            <Link
              key={d.day}
              href={dayHref(d.day)}
              title={`${monthShort} ${d.day}: ${formatMoney(d.income)} in, ${formatMoney(d.expense)} out`}
              aria-label={`${monthShort} ${d.day}`}
              className="flex h-full flex-1 flex-col justify-end gap-[3px]"
            >
              <span
                className="bg-sky block rounded-[3px]"
                style={{ height: `${barScale(d.income)}px` }}
              />
              <span
                className={cn('block rounded-[3px]', isSelected ? 'bg-iris' : 'bg-ink-muted/40')}
                style={{ height: `${barScale(d.expense)}px` }}
              />
            </Link>
          );
        })}
      </div>
      <div className="bg-line mt-2 h-px" />
      <div className="text-ink-muted mt-2 flex justify-between font-mono text-xs">
        {mode === 'month' ? (
          <>
            <span>Day 1</span>
            <span>Day {Math.round(data.daysInMonth / 2)}</span>
            <span>Day {data.daysInMonth}</span>
          </>
        ) : (
          <>
            <span>Day {bars[0]?.day ?? 1}</span>
            <span>Day {bars[bars.length - 1]?.day ?? 1}</span>
          </>
        )}
      </div>
    </div>
  );

  const noActivity =
    Number(hero.income) === 0 &&
    Number(hero.expense) === 0 &&
    Number(hero.saved) === 0 &&
    !cycleCard;
  const isEmpty = !zbb && budgets.length === 0 && noActivity;
  const needsSetup = !zbb && noActivity && (!setup.hasTransactionAccount || !setup.hasCategories);

  // With ?day= present, below lg the Day panel *is* the screen (per the plan's
  // "no new route" decision). The swap lives on new wrapper divs rather than
  // appended classes: `cn` is a plain join, so a `hidden` tacked onto an
  // existing className can lose to whatever display utility is already there.
  const dayFocus = day !== undefined;

  return (
    <div className="animate-[fade-up_0.3s_ease-out] pb-20 lg:pb-0">
      <BudgetModeCookieSync mode={budgetSettings.mode} />
      <div className={dayFocus ? 'hidden lg:block' : undefined}>
        <ScreenHeader
          title="Overview"
          description={
            <>
              <span className="hidden lg:inline">Here&rsquo;s where things stand this month.</span>
              <span className="lg:hidden">
                {data.month < currentMonthNum() ? 'Closed month,' : 'Open month,'}{' '}
                {monthRangeLabel(data.month)}
              </span>
            </>
          }
          periodSlot={<PeriodPopover month={data.month} />}
          actions={
            <div className="hidden gap-2 lg:flex">
              <ButtonLink href="/import" variant="secondary">
                Import CSV
              </ButtonLink>
              <AddTransactionLink />
            </div>
          }
        />

        {needsSetup && !isEmpty && (
          <FirstRunSetup
            hasAccount={setup.hasTransactionAccount}
            hasCategories={setup.hasCategories}
          />
        )}

        {needsSetup && isEmpty ? (
          setup.hasTransactionAccount || setup.hasCategories ? (
            <FirstRunSetup
              hasAccount={setup.hasTransactionAccount}
              hasCategories={setup.hasCategories}
            />
          ) : (
            <Intro month={data.month} />
          )
        ) : isEmpty ? (
          <div className="border-line bg-paper-raised mt-6.5 rounded-2xl border p-8 text-center lg:p-18">
            <Coin level={0} size={96} className="mx-auto" />
            <h2 className="font-display mt-6.5 text-xl font-semibold">Nothing to chart yet</h2>
            <p className="text-ink-muted mx-auto mt-2 max-w-[420px] text-sm leading-relaxed text-pretty">
              Import a statement or add a transaction. Your income, spending and budgets for this
              period show up here as soon as there is data.
            </p>
            <div className="mt-6 flex justify-center gap-2.5">
              <ButtonLink href="/import">Import CSV</ButtonLink>
              <AddTransactionLink variant="secondary" />
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4 lg:mt-6.5 lg:gap-5">
            {zbb ? (
              <ZbbHeroCard data={zbb} timing={hero.timing} />
            ) : (
              <MonthHero key={data.month} month={data.month} hero={hero} />
            )}
            {/* One column on phones, where the queue comes before the lists. */}
            <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.5fr_1fr] lg:items-start lg:gap-5">
              <div className="contents min-w-0 flex-col gap-5 lg:flex">
                {zbb ? (
                  <>
                    <ZbbSuggestionsCard data={zbb} />
                    <ZbbHealthCard data={zbb} monthShortLabel={monthShort} />
                  </>
                ) : (
                  <BudgetList budgets={budgets} month={data.month} />
                )}

                <div className="border-line bg-paper-raised rounded-2xl border p-5.5">
                  <div className="mb-4.5 flex items-baseline justify-between">
                    <h2 className="font-display text-base font-semibold">Spending by category</h2>
                    <span className="text-ink-muted text-xs">all expenses this month</span>
                  </div>
                  <ExpensePie slices={expenseBreakdown} total={hero.expense} month={data.month} />
                  <SpreadNote shares={data.spreadShares} total={data.spreadTotal} />
                </div>

                <div className="border-line bg-paper-raised hidden rounded-2xl border p-5.5 lg:block">
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-display text-base font-semibold">By day</h2>
                    <span className="text-ink-muted text-xs">Pick a day to see what was spent</span>
                  </div>
                  {byDayBars(
                    getByDayBars(dayBars, 'month', selectedDay.day, data.daysInMonth),
                    'block',
                    'month',
                  )}
                </div>
              </div>

              <div className="contents min-w-0 flex-col gap-5 lg:flex">
                {zbb && <ZbbAllocationCard data={zbb} />}
                <div data-testid="day-panel-desktop" className="hidden lg:block">
                  <DayPanel
                    month={data.month}
                    selectedDay={selectedDay}
                    daysInMonth={data.daysInMonth}
                    dayHref={dayHref}
                  />
                </div>

                {triage.total > 0 && (
                  <div className="border-iris bg-iris-soft order-first rounded-2xl border p-5.5 lg:order-none">
                    <div className="flex items-baseline justify-between">
                      <h2 className="font-display text-base font-semibold">
                        {triage.total} need{triage.total === 1 ? 's' : ''} a category
                      </h2>
                      <Link
                        href="/categorize"
                        className="text-iris -my-3 py-3 text-sm font-semibold"
                      >
                        Categorize
                      </Link>
                    </div>
                    <p className="text-ink/80 mt-2 text-sm leading-snug">
                      {triage.matched > 0
                        ? `Your rules already picked a category for ${triage.matched}. They just need a yes.`
                        : 'Your budgets and trends are missing them until they have one.'}
                    </p>
                  </div>
                )}

                {cycleCard && (
                  <div className="border-line bg-paper-raised rounded-2xl border p-5.5">
                    <div className="flex items-baseline justify-between">
                      <h2 className="font-display text-base font-semibold">
                        {cycleCard.accountName}
                      </h2>
                      <span className="text-ink-muted text-xs">
                        closes in {cycleCard.closesInDays} day
                        {cycleCard.closesInDays === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-2.5 font-mono text-2xl tracking-[-0.02em]">
                      {formatMoney(cycleCard.balance)}
                    </div>
                    <div className="text-ink-muted mt-1 text-xs">
                      Cycle {cycleCard.cycleLabel},{' '}
                      <span className="text-ink font-mono">
                        {formatMoney(cycleCard.cycleSpend)}
                      </span>{' '}
                      so far
                    </div>
                    <div className="bg-paper-sunk mt-3.5 h-1.5 overflow-hidden rounded-full">
                      <div
                        className="bg-water h-full rounded-full"
                        style={{ width: `${Math.round(cycleCard.progress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {dayFocus && (
        <div className="lg:hidden" data-testid="day-panel-mobile">
          <DayPanel
            month={data.month}
            selectedDay={selectedDay}
            daysInMonth={data.daysInMonth}
            dayHref={dayHref}
            backHref={month ? `/dashboard?month=${month}` : '/dashboard'}
          />
        </div>
      )}

      <MobileActionBar />
    </div>
  );
};

export default DashboardPage;
