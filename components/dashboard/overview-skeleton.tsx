'use client';

import { useStoredBudgetMode } from '@/lib/budget-mode-cookie';

const pulse = 'bg-paper-sunk [animation:om-pulse_1.4s_ease-in-out_infinite]';

/** the month panel at the top, with its four figures */
const HeroPlaceholder = (): React.ReactElement => (
  <div className="bg-paper-raised rounded-card p-5 lg:px-10 lg:py-8">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center lg:gap-9">
      <div
        className={`mx-auto size-[196px] shrink-0 rounded-full sm:mx-0 sm:size-[228px] ${pulse}`}
      />
      <div className="flex-1">
        <div className={`h-9 w-full max-w-[320px] rounded-lg ${pulse}`} />
        <div className={`mt-3.5 h-4 w-full max-w-[240px] rounded-md ${pulse}`} />
      </div>
    </div>
    <div className="border-line mt-6 grid grid-cols-2 gap-4 border-t pt-5 sm:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={`h-11 w-24 rounded-md ${pulse}`} />
      ))}
    </div>
  </div>
);

/** ruled rows, each a small ring beside a name and a bar */
const RowsPlaceholder = (): React.ReactElement => (
  <div className="flex flex-col gap-5 pt-10">
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="flex items-center gap-4">
        <div className={`size-7 shrink-0 rounded-full ${pulse}`} />
        <div className="flex-1">
          <div className={`h-3 w-32 rounded-md ${pulse}`} />
          <div className={`mt-2.5 h-1.5 w-full rounded-full ${pulse}`} />
        </div>
      </div>
    ))}
  </div>
);

const OverviewPlaceholder = ({ testId }: { testId: string }): React.ReactElement => (
  <div data-testid={testId} className="mt-5 flex flex-col gap-8 lg:mt-6 lg:gap-10">
    <HeroPlaceholder />
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.55fr_1fr] lg:gap-10">
      <div className="flex flex-col gap-8 lg:gap-10">
        <RowsPlaceholder />
        <div className={`rounded-card h-[150px] ${pulse}`} />
      </div>
      <div className="flex flex-col gap-8 lg:gap-10">
        <div className={`rounded-card h-[280px] ${pulse}`} />
        <div className={`rounded-card h-[150px] ${pulse}`} />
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
