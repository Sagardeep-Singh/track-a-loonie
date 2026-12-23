import Link from 'next/link';
import { ButtonLink } from '@/components/ui/button';
import { Ring, RingAmount } from '@/components/ui/ring';
import {
  overviewExpenseHref,
  overviewIncomeHref,
  overviewNetHref,
} from '@/lib/dashboard/drilldown';
import { monthSummary, overLimitNote } from '@/lib/dashboard/month-summary';
import { formatMoney } from '@/lib/format';
import type { OverviewData } from '@/lib/services/overview';
import { budgetStatus, type BudgetStatus } from '@/lib/ui/budget-status';

type MonthFigure = { label: string; value: string; href: string };

/** The panel at the top of the Overview: the large ring, one sentence and four figures. */
export const MonthPanel = ({
  monthName,
  share,
  status,
  ring,
  line,
  note,
  figures,
  footnote,
  children,
  ...props
}: {
  monthName: string;
  share: number;
  status: BudgetStatus;
  ring: { amount: string | null; label: string };
  line: string;
  note?: React.ReactNode;
  figures: MonthFigure[];
  footnote?: string;
  children?: React.ReactNode;
  'data-testid': string;
}): React.ReactElement => (
  <section
    aria-label={`${monthName} at a glance`}
    className="bg-paper-raised rounded-card flex flex-col items-center gap-5 p-5 text-center sm:flex-row sm:gap-8 sm:text-left lg:gap-12 lg:px-10 lg:py-8"
    {...props}
  >
    <Ring share={share} status={status} size={228} className="max-sm:max-w-[196px]">
      {ring.amount === null ? (
        <span className="text-ink-muted text-sm">{ring.label}</span>
      ) : (
        <RingAmount amount={ring.amount} label={ring.label} />
      )}
    </Ring>
    <div className="w-full min-w-0 flex-1">
      <h2 className="font-display text-[25px] leading-[29px] tracking-[-0.01em] text-balance lg:text-[32px] lg:leading-9">
        {line}
      </h2>
      {note && <p className="text-ink-muted mt-2 max-w-[34em] text-base">{note}</p>}
      {children}
      <div className="border-line mt-5 grid grid-cols-2 gap-x-10 gap-y-3 border-t pt-5 text-left xl:flex xl:flex-wrap">
        {figures.map((f) => (
          <Link key={f.label} href={f.href} className="group rounded-control">
            <span className="text-ink-muted block text-sm">{f.label}</span>
            <span className="block font-mono text-[19px] leading-[26px] font-semibold group-hover:underline">
              {formatMoney(f.value)}
            </span>
          </Link>
        ))}
      </div>
      {footnote && <p className="text-ink-muted mt-3 text-left text-xs">{footnote}</p>}
    </div>
  </section>
);

/** How much of the month's budget is left, for people who set spending limits. */
export const MonthHero = ({
  month,
  hero,
  budgets,
}: {
  month: number;
  hero: OverviewData['hero'];
  budgets: OverviewData['budgets'];
}): React.ReactElement => {
  const limit = Number(hero.limit);
  const used = Number(hero.spent);
  const { amount, label, line } = monthSummary(limit, used, hero.timing);

  return (
    <MonthPanel
      data-testid="month-hero"
      monthName={hero.timing.name}
      share={hero.hasBudget ? used / limit : 0}
      status={hero.hasBudget ? budgetStatus(used, limit) : 'fine'}
      ring={{ amount, label }}
      line={line}
      note={overLimitNote(budgets, hero.timing.phase)}
      figures={[
        { label: 'In', value: hero.income, href: overviewIncomeHref(month) },
        { label: 'Out', value: hero.expense, href: overviewExpenseHref(month) },
        { label: 'Saved', value: hero.saved, href: '/budgets' },
        { label: 'Net', value: hero.net, href: overviewNetHref(month) },
      ]}
      footnote={`Transfers between your own accounts aren’t counted.${
        Number(hero.saved) !== 0
          ? ' Net is what came in, minus what went out and what you saved.'
          : ''
      }`}
    >
      {!hero.hasBudget && (
        <ButtonLink variant="secondary" href={`/budgets?month=${month}`} className="mt-4">
          Set a budget
        </ButtonLink>
      )}
    </MonthPanel>
  );
};
