import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { Ring } from '@/components/ui/ring';
import { Money } from '@/components/ui/money';
import { cn } from '@/lib/cn';
import { overviewDayHref } from '@/lib/dashboard/drilldown';
import type { OverviewData } from '@/lib/services/overview';
import { formatMoney } from '@/lib/format';

/**
 * Overview's selected-day panel. Rendered as a side card at lg+ and as the
 * whole Day screen below lg (same `?day=N` URL contract, no new route),
 * where `backHref` leads back.
 */
export const DayPanel = ({
  month,
  selectedDay,
  daysInMonth,
  dayHref,
  backHref,
}: {
  month: number;
  selectedDay: OverviewData['selectedDay'];
  daysInMonth: number;
  dayHref: (day: number) => string;
  backHref?: string;
}): React.ReactElement => (
  <section aria-label="Selected day">
    {backHref && (
      <Link
        href={backHref}
        className="text-ink-muted mb-3.5 inline-flex items-center gap-1 text-sm font-medium lg:hidden"
      >
        <ChevronLeft size={14} /> Back to Overview
      </Link>
    )}
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-section">{selectedDay.weekday}</h2>
        <div className="text-ink-muted mt-0.5 text-xs">{selectedDay.dateLabel}</div>
      </div>
      <div className="flex shrink-0 gap-1">
        <Link
          href={dayHref(Math.max(selectedDay.day - 1, 1))}
          aria-label="Previous day"
          className="border-control text-ink hover:border-ink rounded-control flex size-11 items-center justify-center border text-sm lg:size-9"
        >
          ‹
        </Link>
        <Link
          href={dayHref(Math.min(selectedDay.day + 1, daysInMonth))}
          aria-label="Next day"
          className="border-control text-ink hover:border-ink rounded-control flex size-11 items-center justify-center border text-sm lg:size-9"
        >
          ›
        </Link>
      </div>
    </div>

    <div className="mt-4.5 flex items-center gap-5">
      <Ring share={selectedDay.fraction} status={selectedDay.over ? 'over' : 'fine'} size={88} />
      <div className="min-w-0">
        <div className="text-ink-muted text-xs font-semibold">Spent</div>
        <div
          className={cn(
            'font-display text-[23px] leading-7',
            selectedDay.over ? 'text-rose' : 'text-ink',
          )}
        >
          {formatMoney(selectedDay.spent)}
        </div>
        <div className="text-ink-muted mt-1 text-xs leading-snug">{selectedDay.note}</div>
      </div>
    </div>

    {selectedDay.rows.length > 0 ? (
      <div className="border-line mt-4 border-t">
        <div>
          {/* Each row opens that transaction's edit drawer on Transactions,
            scoped to this day, rather than duplicating the drawer here. */}
          {selectedDay.rows.map((row) => (
            <Link
              key={row.id}
              href={overviewDayHref(month, selectedDay.day, row.id)}
              className="ledger-row hover:bg-paper-raised flex items-center gap-3.5 py-3 text-sm last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{row.payee}</div>
                <div className="text-ink-muted mt-0.5 text-xs">
                  {row.categoryName}
                  {row.isSpread && '. Spread over months, not counted on this day'}
                </div>
              </div>
              <Money value={row.amount} tone={row.tone} className="shrink-0 text-sm tabular-nums" />
            </Link>
          ))}
        </div>
        <Link
          href={overviewDayHref(month, selectedDay.day)}
          className="text-iris mt-3 inline-block text-sm font-semibold"
        >
          View in Transactions
        </Link>
      </div>
    ) : (
      <div className="border-line text-ink-muted mt-4 border-t pt-4.5 text-center text-sm">
        Nothing logged this day.
      </div>
    )}
  </section>
);
