import Link from 'next/link';
import { getServerAuthSession } from '@/lib/auth/session';
import { getOverviewData, type OverviewDayBar } from '@/lib/services/overview';
import { ScreenHeader } from '@/components/nav/screen-header';
import { ButtonLink } from '@/components/ui/button';
import { Ring } from '@/components/ui/ring';
import { AddTransactionLink } from '@/components/transactions/add-transaction-link';
import { MobileActionBar } from '@/components/nav/mobile-action-bar';
import { BudgetList } from '@/components/dashboard/budget-list';
import { MonthHero } from '@/components/dashboard/month-hero';
import { BudgetModeCookieSync } from '@/components/budgets/budget-mode-cookie-sync';
import { CategoryQueue } from '@/components/dashboard/category-queue';
import { PeriodPopover } from '@/components/dashboard/period-popover';
import { ExpensePie } from '@/components/dashboard/expense-pie';
import { DayPanel } from '@/components/dashboard/day-panel';
import { SpreadNote } from '@/components/dashboard/spread-note';
import { getByDayBars } from '@/lib/dashboard/day-bars';
import { Section } from '@/components/ui/section';
import { cn } from '@/lib/cn';
import { getStoredPeriod } from '@/lib/period-cookie';
import { getViewerTimeZone } from '@/lib/timezone-cookie';
import { currentMonthNumber } from '@/lib/format';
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

const DashboardPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ day?: string; month?: string }>;
}): Promise<React.ReactElement> => {
  const { day, month } = await searchParams;
  const session = await getServerAuthSession();
  const userId = session!.user.id;
  const timeZone = await getViewerTimeZone();
  const currentMonth = currentMonthNumber(timeZone);
  // No month in the URL: open on the period last picked on any screen.
  const storedMonth = month ? undefined : selectionMonth(await getStoredPeriod(), currentMonth);
  const [data, budgetSettings, setup] = await Promise.all([
    getOverviewData(userId, {
      day: day ? Number(day) : undefined,
      month: month ? Number(month) : storedMonth,
      timeZone,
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
      ? await getZbbOverview(userId, data.month, timeZone)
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
                className={cn('block rounded-[3px]', isSelected ? 'bg-ink' : 'bg-ink-muted/40')}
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
  // the year only when it isn't this one
  const isThisYear = Math.floor(data.month / 100) === Math.floor(currentMonth / 100);

  const dayFocus = day !== undefined;

  return (
    <div className="animate-[fade-up_0.3s_ease-out] pb-20 lg:pb-0">
      <BudgetModeCookieSync mode={budgetSettings.mode} />
      <div className={dayFocus ? 'hidden lg:block' : undefined}>
        <ScreenHeader
          title={
            isThisYear ? hero.timing.name : `${hero.timing.name} ${Math.floor(data.month / 100)}`
          }
          periodSlot={<PeriodPopover month={data.month} label="Change month" />}
          actions={
            // the empty state below has the same two buttons
            isEmpty && !needsSetup ? undefined : (
              <div className="hidden gap-2 lg:flex">
                <ButtonLink href="/import" variant="secondary">
                  Import CSV
                </ButtonLink>
                <AddTransactionLink />
              </div>
            )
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
          <div className="bg-paper-raised rounded-card mt-6.5 p-8 text-center lg:p-18">
            <Ring share={0} size={96} />
            <h2 className="font-display mt-5 text-2xl">Nothing to chart yet</h2>
            <p className="text-ink-muted mx-auto mt-2 max-w-[420px] text-sm leading-relaxed text-pretty">
              Import a statement or log a transaction. Your income, spending and budgets for this
              period show up here as soon as there is data.
            </p>
            <div className="mt-6 flex justify-center gap-2.5">
              <ButtonLink href="/import">Import CSV</ButtonLink>
              <AddTransactionLink variant="secondary" />
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-8 lg:mt-6 lg:gap-10">
            {zbb ? (
              <ZbbHeroCard data={zbb} timing={hero.timing} />
            ) : (
              <MonthHero month={data.month} hero={hero} budgets={budgets} />
            )}
            {/* One column on phones, where the queue comes before the lists. */}
            <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[1.55fr_1fr] lg:items-start lg:gap-10">
              <div className="contents min-w-0 flex-col gap-10 lg:flex">
                {zbb ? (
                  <>
                    <ZbbSuggestionsCard data={zbb} />
                    <ZbbHealthCard data={zbb} monthShortLabel={monthShort} />
                  </>
                ) : (
                  <BudgetList budgets={budgets} month={data.month} />
                )}

                <Section
                  title="Spending by category"
                  aside={<span className="text-ink-muted text-xs">All expenses</span>}
                >
                  <div className="pt-5">
                    <ExpensePie slices={expenseBreakdown} total={hero.expense} month={data.month} />
                    <SpreadNote shares={data.spreadShares} total={data.spreadTotal} />
                  </div>
                </Section>

                <Section
                  title="By day"
                  className="hidden lg:block"
                  aside={
                    <span className="text-ink-muted text-xs">
                      <span className="bg-sky mr-1.5 inline-block size-2.5 rounded-full" />
                      In
                      <span className="bg-ink-muted/40 mr-1.5 ml-3 inline-block size-2.5 rounded-full" />
                      Out
                    </span>
                  }
                >
                  <div className="pt-5">
                    {byDayBars(
                      getByDayBars(dayBars, 'month', selectedDay.day, data.daysInMonth),
                      'block',
                      'month',
                    )}
                  </div>
                </Section>
              </div>

              <div className="contents min-w-0 flex-col gap-10 lg:flex">
                <div className="order-first flex flex-col empty:hidden lg:order-none">
                  <CategoryQueue triage={triage} />
                  {cycleCard && (
                    <div
                      className={cn(
                        'border-line flex items-center justify-between gap-4 py-3',
                        triage.total > 0 ? 'border-t' : 'border-y',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{cycleCard.accountName}</div>
                        <div className="text-ink-muted text-xs">
                          Statement closes {cycleCard.closesOn}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-sm font-semibold">
                          {formatMoney(cycleCard.cycleSpend)}
                        </div>
                        <div className="text-ink-muted text-xs">spent so far</div>
                      </div>
                    </div>
                  )}
                </div>
                {zbb && <ZbbAllocationCard data={zbb} />}
                <div data-testid="day-panel-desktop" className="hidden lg:block">
                  <DayPanel
                    month={data.month}
                    selectedDay={selectedDay}
                    daysInMonth={data.daysInMonth}
                    dayHref={dayHref}
                  />
                </div>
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
