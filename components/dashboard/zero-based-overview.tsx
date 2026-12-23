import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Coin } from '@/components/ui/coin';
import {
  overviewCategoryHref,
  overviewExpenseHref,
  overviewIncomeHref,
} from '@/lib/dashboard/drilldown';
import type { MonthTiming } from '@/lib/dashboard/month-summary';
import { cn } from '@/lib/cn';
import type { CategoryHealth, InsightTone, Suggestion } from '@/lib/budgets/zero-based-insights';
import type { FrontendZbbOverview } from '@/lib/services/zeroBased';
import { formatMoney } from '@/lib/format';
import { assignCategoryColors } from '@/lib/ui/category-color';

/**
 * The zero-based Overview cards. They replace the spending-limits hero and
 * budgets when the user is in zero-based mode; everything else on the
 * Overview (cash flow, spending pie, by-day bars, day panel) stays as is.
 * Server components only: every action is a link.
 */

const moneyCents = (cents: number): string => formatMoney(cents / 100);

const TONE_DOT: Record<InsightTone, string> = {
  rose: 'bg-rose',
  iris: 'bg-iris',
  sky: 'bg-sky',
  neutral: 'bg-ink-muted',
};

const OTHER_COLOR = 'var(--ink-muted)';
const READY_COLOR = 'var(--line)';

const card = 'border-line bg-paper-raised rounded-2xl border p-4.5 lg:p-5.5';

const actionHref = (action: NonNullable<Suggestion['action']>, month: number): string => {
  if (action.kind === 'categorize') return '/categorize';
  if (action.kind === 'category') return overviewCategoryHref(month, [action.categoryId]);
  return `/budgets?month=${action.month}`;
};

const readyState = (ready: number): { headline: string; detail: string } => {
  if (ready < 0) {
    return {
      headline: `${formatMoney(-ready)} too much assigned`,
      detail: 'More is assigned than you have. Take some back to get to $0.',
    };
  }
  if (ready > 0) {
    return {
      headline: `${formatMoney(ready)} ready to assign`,
      detail: 'Give these dollars a job: a bill, a goal or next month.',
    };
  }
  return { headline: 'Every dollar has a job', detail: 'Nothing is left to assign.' };
};

export const ZbbHeroCard = ({
  data,
  timing,
}: {
  data: FrontendZbbOverview;
  timing: MonthTiming;
}): React.ReactElement => {
  const ready = Number(data.readyToAssign);
  const { headline, detail } = readyState(ready);
  const overspent = Number(data.overspent);
  const available = Number(data.availableTotal);
  const funded = available + Number(data.spentThisMonth);

  const stats: { label: string; value: string; href: string }[] = [
    { label: 'In', value: data.incomeThisMonth, href: overviewIncomeHref(data.month) },
    { label: 'Assigned', value: data.assignedThisMonth, href: `/budgets?month=${data.month}` },
    { label: 'Out', value: data.spentThisMonth, href: overviewExpenseHref(data.month) },
    { label: 'Available', value: data.availableTotal, href: `/budgets?month=${data.month}` },
  ];

  return (
    <section
      aria-label={`${timing.name} at a glance`}
      className="bg-lake rounded-2xl p-5 text-white lg:p-8"
      data-testid="zbb-hero"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center lg:gap-9">
        <Coin
          level={funded > 0 ? available / funded : 0}
          over={ready < 0}
          days={{ total: timing.daysInMonth, gone: timing.daysInMonth - timing.daysLeft }}
          size={210}
          className="mx-auto sm:mx-0"
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-balance lg:text-[40px] lg:leading-[1.1]">
            {headline}
          </h2>
          <p className="text-lake-muted mt-2 text-base">
            {detail}
            {overspent > 0 && ` ${formatMoney(overspent)} is overspent.`}
          </p>
          {Number(data.nextMonthAssigned) > 0 && (
            <p className="text-lake-muted mt-2 text-sm">
              {formatMoney(data.nextMonthAssigned)} is already set aside for next month.
            </p>
          )}
          <p className="text-lake-muted mt-3 text-xs">
            The water is what&rsquo;s still available. The marks around it are days left.
          </p>
        </div>
      </div>
      <div className="border-lake-line mt-6 grid grid-cols-2 gap-x-5 gap-y-4 border-t pt-5 sm:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group min-w-0 rounded-lg">
            <span className="text-lake-muted block text-sm">{s.label}</span>
            <span className="mt-0.5 block truncate font-mono text-lg font-semibold group-hover:underline">
              {formatMoney(s.value)}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};

export const ZbbSuggestionsCard = ({ data }: { data: FrontendZbbOverview }): React.ReactElement => (
  <div className={card} data-testid="zbb-suggestions">
    <h2 className="font-display text-base font-semibold">What to do next</h2>
    <ul className="mt-3 flex flex-col">
      {data.suggestions.map((s) => (
        <li
          key={s.id}
          data-testid={`zbb-suggestion-${s.id}`}
          className="border-line flex gap-3 border-t py-3 first:border-t-0 first:pt-1"
        >
          <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', TONE_DOT[s.tone])} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">{s.title}</div>
            <p className="text-ink-muted mt-0.5 text-xs leading-snug">{s.detail}</p>
            {s.action && (
              <Link
                href={actionHref(s.action, data.month)}
                className="text-iris mt-1.5 inline-flex items-center gap-1 text-xs font-semibold"
              >
                {s.action.label}
                <ArrowRight size={13} />
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  </div>
);

export const ZbbAllocationCard = ({
  data,
}: {
  data: FrontendZbbOverview;
}): React.ReactElement | null => {
  const total = data.allocation.reduce((sum, s) => sum + s.cents, 0);
  if (total <= 0) return null;

  const colors = assignCategoryColors(
    data.allocation.filter((s) => s.kind === 'category').map((s) => s.label),
  );
  const slices = data.allocation.map((s) => {
    const color =
      s.kind === 'ready' ? READY_COLOR : s.kind === 'other' ? OTHER_COLOR : colors.get(s.label)!;
    return { ...s, color, share: s.cents / total };
  });

  return (
    <div className={card} data-testid="zbb-allocation">
      <div className="flex items-baseline justify-between gap-2.5">
        <h2 className="font-display text-base font-semibold">Where your money is</h2>
        <span className="text-ink-muted font-mono text-xs">{moneyCents(total)}</span>
      </div>
      <div
        className="bg-paper-sunk mt-3.5 flex h-3 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={slices.map((s) => `${s.label} ${moneyCents(s.cents)}`).join(', ')}
      >
        {slices.map((s) => (
          <span
            key={s.categoryId ?? s.kind}
            className="block h-full"
            style={{ width: `${Math.max(s.share * 100, 1)}%`, background: s.color }}
          />
        ))}
      </div>
      <ul className="mt-3.5 flex flex-col gap-2">
        {slices.map((s) => (
          <li key={s.categoryId ?? s.kind} className="flex items-center gap-2.5 text-sm">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="text-ink-muted font-mono text-xs tabular-nums">
              {Math.round(s.share * 100)}%
            </span>
            <span className="w-24 text-right font-mono text-xs tabular-nums">
              {moneyCents(s.cents)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const STATUS_LABEL: Record<CategoryHealth['status'], string> = {
  overspent: 'Overspent',
  'at-risk': 'Running low',
  underfunded: 'Below target',
  funded: 'On track',
};

const STATUS_PILL: Record<CategoryHealth['status'], string> = {
  overspent: 'bg-rose-soft text-rose',
  'at-risk': 'bg-brass-soft text-brass',
  underfunded: 'bg-paper-sunk text-ink-muted',
  funded: 'bg-sky-soft text-sky',
};

const HEALTH_ROWS = 8;

export const ZbbHealthCard = ({
  data,
  monthShortLabel,
}: {
  data: FrontendZbbOverview;
  monthShortLabel: string;
}): React.ReactElement => {
  const rows = data.health.slice(0, HEALTH_ROWS);
  return (
    <div className={card} data-testid="zbb-health">
      <div className="mb-3.5 flex items-baseline justify-between gap-2.5">
        <h2 className="font-display text-base font-semibold">Categories</h2>
        <Link
          href={`/budgets?month=${data.month}`}
          className="text-iris -my-3 py-3 text-sm font-semibold"
        >
          {data.health.length > HEALTH_ROWS ? `See all ${data.health.length}` : 'Open budget'}
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-ink-muted text-sm">
          Nothing assigned yet this month.{' '}
          <Link href={`/budgets?month=${data.month}`} className="text-iris font-medium">
            Start assigning
          </Link>
          .
        </p>
      ) : (
        <ul className="-mx-2">
          {rows.map((h) => {
            return (
              <li key={h.categoryId} data-testid={`zbb-health-${h.categoryName}`}>
                <Link
                  href={overviewCategoryHref(data.month, [h.categoryId])}
                  className="hover:bg-paper flex items-center gap-3 rounded-[10px] px-2 py-2"
                >
                  <Coin
                    level={h.fundedCents > 0 ? h.availableCents / h.fundedCents : 0}
                    over={h.availableCents < 0}
                    size={36}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate text-sm font-medium">{h.categoryName}</span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-px text-xs font-semibold',
                          STATUS_PILL[h.status],
                        )}
                      >
                        {h.status === 'at-risk' && h.runOutDay !== null
                          ? `Empty around ${monthShortLabel} ${h.runOutDay}`
                          : STATUS_LABEL[h.status]}
                      </span>
                    </span>
                    <span className="text-ink-muted mt-0.5 block text-xs">
                      {moneyCents(h.activityCents)} spent of {moneyCents(h.fundedCents)}
                      {h.targetShortfallCents > 0 &&
                        `, ${moneyCents(h.targetShortfallCents)} below target`}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 font-mono text-sm font-semibold',
                      h.availableCents < 0 ? 'text-rose' : 'text-ink',
                    )}
                  >
                    {moneyCents(h.availableCents)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
