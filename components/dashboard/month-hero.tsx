'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { Coin } from '@/components/ui/coin';
import { ButtonLink } from '@/components/ui/button';
import {
  overviewExpenseHref,
  overviewIncomeHref,
  overviewNetHref,
} from '@/lib/dashboard/drilldown';
import { monthSummary } from '@/lib/dashboard/month-summary';
import { formatAmount, formatMoney } from '@/lib/format';
import type { OverviewData } from '@/lib/services/overview';

const MAX_TRY = 400;

const Figure = ({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href: string;
}): React.ReactElement => (
  <Link href={href} className="group rounded-lg">
    <span className="text-lake-muted block text-sm">{label}</span>
    <span className="mt-0.5 block font-mono text-lg font-semibold group-hover:underline">
      {formatMoney(value)}
    </span>
  </Link>
);

/** The top of the Overview: one coin that says how much of the month's money is left. */
export const MonthHero = ({
  month,
  hero,
}: {
  month: number;
  hero: OverviewData['hero'];
}): React.ReactElement => {
  const sliderId = useId();
  const [tryAmount, setTryAmount] = useState(0);
  const { timing } = hero;
  const limit = Number(hero.limit);
  const used = Number(hero.spent) + tryAmount;
  const { headline, detail } = monthSummary(limit, used, timing);
  const canTry = hero.hasBudget && timing.phase === 'current';

  return (
    <section
      aria-label={`${timing.name} at a glance`}
      data-testid="month-hero"
      className="bg-lake rounded-2xl p-5 text-white lg:p-8"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center lg:gap-9">
        <Coin
          level={limit > 0 ? (limit - used) / limit : 0}
          over={used > limit && hero.hasBudget}
          days={{ total: timing.daysInMonth, gone: timing.daysInMonth - timing.daysLeft }}
          size={210}
          className="mx-auto sm:mx-0"
        />
        <div className="min-w-0 flex-1">
          <div aria-live="polite">
            <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-balance lg:text-[40px] lg:leading-[1.1]">
              {headline}
            </h2>
            <p className="text-lake-muted mt-2 text-base">{detail}</p>
          </div>
          {!hero.hasBudget && (
            <ButtonLink variant="gold" href={`/budgets?month=${month}`} className="mt-4">
              Set a budget
            </ButtonLink>
          )}
          {canTry && (
            <div className="mt-5 max-w-md">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <label htmlFor={sliderId}>Thinking of buying something?</label>
                <output htmlFor={sliderId} className="font-mono font-semibold">
                  {formatAmount(tryAmount)}
                </output>
              </div>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={MAX_TRY}
                step={5}
                value={tryAmount}
                aria-valuetext={formatAmount(tryAmount)}
                onChange={(e) => setTryAmount(Number(e.target.value))}
                className="spend-range mt-1 h-8 w-full cursor-pointer"
              />
            </div>
          )}
          {hero.hasBudget && (
            <p className="text-lake-muted mt-3 text-xs">
              The water is money left. The marks around it are days left.
            </p>
          )}
        </div>
      </div>
      <div className="border-lake-line mt-6 grid grid-cols-2 gap-x-5 gap-y-4 border-t pt-5 sm:grid-cols-4">
        <Figure label="In" value={hero.income} href={overviewIncomeHref(month)} />
        <Figure label="Out" value={hero.expense} href={overviewExpenseHref(month)} />
        <Figure label="Saved" value={hero.saved} href="/budgets" />
        <Figure label="Net" value={hero.net} href={overviewNetHref(month)} />
      </div>
      <p className="text-lake-muted mt-3 text-xs">
        Transfers between your own accounts aren&rsquo;t counted.
        {Number(hero.saved) !== 0 &&
          ' Net is what came in, minus what went out and what you saved.'}
      </p>
    </section>
  );
};
