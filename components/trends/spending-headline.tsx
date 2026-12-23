import { cn } from '@/lib/cn';
import type { SpendingTrendsData } from '@/lib/services/trends';
import { formatMoney } from '@/lib/format';

/**
 * A single current value + trend is a stat tile, not a one-bar chart
 * (dataviz skill's "is it even a chart?" table) — deliberately the one
 * piece of this screen that isn't a chart.
 */
export const SpendingHeadline = ({
  headline,
}: {
  headline: SpendingTrendsData['headline'];
}): React.ReactElement => (
  <div>
    <div className="text-ink-muted text-xs font-semibold">Spent, {headline.currentRangeLabel}</div>
    <div className="mt-2 font-mono text-[32px] leading-none font-medium tracking-[-0.03em]">
      {formatMoney(headline.currentTotal)}
    </div>
    {headline.pctChange !== null ? (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={cn(
            'rounded-control px-3 py-1.5 text-sm font-semibold',
            headline.tone === 'rose' ? 'bg-rose-soft text-rose' : 'bg-sky-soft text-sky',
          )}
        >
          {Math.abs(Math.round(headline.pctChange))}% {headline.pctChange > 0 ? 'more' : 'less'}
        </span>
        <span className="text-ink-muted text-sm">than {headline.priorRangeLabel}</span>
      </div>
    ) : (
      <div className="text-ink-muted mt-3 text-sm">No spending in the prior period.</div>
    )}
    <p className="text-ink-muted mt-3 text-xs leading-relaxed">
      Transfers between your own accounts are excluded.
    </p>
  </div>
);
