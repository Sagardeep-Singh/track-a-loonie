'use client';

import { useStoredBudgetMode } from '@/lib/budget-mode-cookie';

const pulse = 'bg-paper-sunk [animation:om-pulse_1.4s_ease-in-out_infinite]';
const card = 'border-line bg-paper-raised rounded-2xl border';

const lakePulse = 'bg-lake-line [animation:om-pulse_1.4s_ease-in-out_infinite]';

/** the coin panel at the top, with its four figures */
const HeroPlaceholder = (): React.ReactElement => (
  <div className="bg-lake rounded-2xl p-5 lg:p-8">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center lg:gap-9">
      <div className={`mx-auto size-[210px] shrink-0 rounded-full sm:mx-0 ${lakePulse}`} />
      <div className="flex-1">
        <div className={`h-9 w-full max-w-[320px] rounded-lg ${lakePulse}`} />
        <div className={`mt-3.5 h-4 w-full max-w-[240px] rounded-md ${lakePulse}`} />
      </div>
    </div>
    <div className="border-lake-line mt-6 grid grid-cols-2 gap-4 border-t pt-5 sm:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={`h-11 w-24 rounded-md ${lakePulse}`} />
      ))}
    </div>
  </div>
);

/** a card of rows, each a small coin beside a name and a bar */
const CoinRowsPlaceholder = (): React.ReactElement => (
  <div className={`${card} flex flex-col gap-5 p-5.5`}>
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="flex items-center gap-4">
        <div className={`size-10 shrink-0 rounded-full ${pulse}`} />
        <div className="flex-1">
          <div className={`h-3 w-32 rounded-md ${pulse}`} />
          <div className={`mt-2.5 h-1.5 w-full rounded-full ${pulse}`} />
        </div>
      </div>
    ))}
  </div>
);

const OverviewPlaceholder = ({ testId }: { testId: string }): React.ReactElement => (
  <div data-testid={testId} className="mt-5 flex flex-col gap-4 lg:mt-6.5 lg:gap-5">
    <HeroPlaceholder />
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.5fr_1fr] lg:gap-5">
      <div className="flex flex-col gap-4 lg:gap-5">
        <CoinRowsPlaceholder />
        <div className={`${card} h-[150px] ${pulse}`} />
      </div>
      <div className="flex flex-col gap-4 lg:gap-5">
        <div className={`${card} h-[280px] ${pulse}`} />
        <div className={`${card} h-[150px] ${pulse}`} />
      </div>
    </div>
  </div>
);

export const OverviewSkeleton = (): React.ReactElement =>
  useStoredBudgetMode() === 'ZERO_BASED' ? (
    <OverviewPlaceholder testId="overview-skeleton-zbb" />
  ) : (
    <OverviewPlaceholder testId="overview-skeleton-limits" />
  );
