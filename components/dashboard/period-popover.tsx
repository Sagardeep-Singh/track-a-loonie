'use client';

import Link from 'next/link';
import {
  startTransition,
  useCallback,
  useEffect,
  useId,
  useOptimistic,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { usePlan } from '@/components/billing/plan-provider';
import { monthRange, shiftMonth, toDateKey } from '@/lib/date';
import { currentMonthNumber } from '@/lib/format';
import { choiceClass } from '@/lib/ui/choice';
import {
  parseDateParam,
  periodSelectionLabel,
  rangeFromSelection,
  selectionFromRange,
  writePeriodCookie,
  type DateRange,
  type PeriodSelection,
} from '@/lib/period-selection';

const MONTH_SHORT = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });
const MONTH_LONG = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' });
const monthName = (month: number): string =>
  MONTH_LONG.format(new Date(Date.UTC(Math.floor(month / 100), (month % 100) - 1, 1)));
const monthShort = (monthIndex: number): string =>
  MONTH_SHORT.format(new Date(Date.UTC(2000, monthIndex, 1)));

/** the viewer's own month, so only read in an event handler: the server's clock can differ */
const viewerMonth = (): number => {
  const now = new Date();
  return now.getFullYear() * 100 + (now.getMonth() + 1);
};

/** The round previous/next pair, for months in the header and years in the picker. */
const StepArrows = ({
  unit,
  onStep,
  previousDisabled,
  className,
}: {
  unit: 'month' | 'year';
  /** nothing older to step to on this plan */
  previousDisabled: boolean;
  onStep: (delta: -1 | 1) => void;
  className: string;
}): React.ReactElement => (
  <>
    {([-1, 1] as const).map((delta) => (
      <button
        key={delta}
        type="button"
        onClick={() => onStep(delta)}
        disabled={delta < 0 && previousDisabled}
        aria-label={`${delta < 0 ? 'Previous' : 'Next'} ${unit}`}
        className={cn(
          'text-ink hover:bg-paper-sunk flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-35 lg:size-10',
          className,
        )}
      >
        {delta < 0 ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
      </button>
    ))}
  </>
);

/** The year's months and (optionally) all time and custom dates, shared by
 * the popover and the sheet. */
const PeriodPickerBody = ({
  selection,
  now,
  viewYear,
  onYearStep,
  onSelect,
  allowCustom,
  customDraft,
  onCustomDraftChange,
  floorMonth,
}: {
  selection: PeriodSelection;
  now: number;
  viewYear: number;
  onYearStep: (delta: -1 | 1) => void;
  onSelect: (selection: PeriodSelection) => void;
  allowCustom: boolean;
  customDraft: { from: string; to: string };
  onCustomDraftChange: (draft: { from: string; to: string }) => void;
  /** oldest month the plan can browse; null = all history */
  floorMonth: number | null;
}): React.ReactElement => {
  // The body renders twice (anchored popover + the hidden mobile sheet), so
  // input ids must be per instance for each label to find its own input.
  const idPrefix = useId();
  const selectedMonth = selection.kind === 'month' ? selection.month : null;
  const [customOpen, setCustomOpen] = useState(selection.kind === 'custom');
  const beforeFloor = (m: number): boolean => floorMonth !== null && m < floorMonth;
  const floorDate = floorMonth === null ? undefined : toDateKey(monthRange(floorMonth).start);
  const customInvalid =
    (!customDraft.from && !customDraft.to) ||
    (!!customDraft.from && !!customDraft.to && customDraft.from > customDraft.to);
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="font-display mr-auto text-2xl">{viewYear}</span>
        <StepArrows
          unit="year"
          onStep={onYearStep}
          previousDisabled={beforeFloor((viewYear - 1) * 100 + 12)}
          className="bg-paper"
        />
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => viewYear * 100 + i + 1).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onSelect({ kind: 'month', month: m })}
            disabled={beforeFloor(m)}
            aria-pressed={m === selectedMonth}
            aria-current={m === now ? 'date' : undefined}
            className={cn(
              'rounded-control relative min-h-13 cursor-pointer text-sm font-medium disabled:cursor-not-allowed disabled:opacity-35 lg:min-h-10',
              m === selectedMonth ? 'bg-ink text-on-ink' : 'text-ink hover:bg-paper',
            )}
          >
            {monthShort((m % 100) - 1)}
            {m === now && (
              <span
                aria-hidden
                className="bg-brass absolute bottom-1.5 left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full lg:bottom-1"
              />
            )}
          </button>
        ))}
      </div>
      {floorMonth !== null && (
        <p className="text-ink-muted mt-3 text-xs">
          Older months are part of Plus.{' '}
          <Link href="/upgrade" className="text-iris font-medium">
            Upgrade
          </Link>
        </p>
      )}
      {allowCustom && (
        <div className="mt-3.5 flex gap-2">
          <button
            type="button"
            onClick={() => onSelect({ kind: 'all' })}
            aria-pressed={selection.kind === 'all'}
            className={cn(choiceClass(selection.kind === 'all'), 'flex-1 whitespace-nowrap')}
          >
            All time
          </button>
          <button
            type="button"
            onClick={() => setCustomOpen((open) => !open)}
            aria-expanded={customOpen}
            className={cn(choiceClass(selection.kind === 'custom'), 'flex-1 whitespace-nowrap')}
          >
            Custom dates
          </button>
        </div>
      )}
      {allowCustom && customOpen && (
        <form
          aria-label="Custom dates"
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (customInvalid) return;
            onSelect({
              kind: 'custom',
              from: customDraft.from || null,
              to: customDraft.to || null,
            });
          }}
        >
          {/* stacked: two native date inputs don't fit side by side in the
              320px popover */}
          <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
            <span aria-hidden className="text-ink-muted text-xs">
              From
            </span>
            <Input
              id={`${idPrefix}-from`}
              aria-label="From"
              type="date"
              min={floorDate}
              value={customDraft.from}
              onChange={(e) => onCustomDraftChange({ ...customDraft, from: e.target.value })}
              className="w-full min-w-0"
            />
            <span aria-hidden className="text-ink-muted text-xs">
              To
            </span>
            <Input
              id={`${idPrefix}-to`}
              aria-label="To"
              type="date"
              min={floorDate}
              value={customDraft.to}
              onChange={(e) => onCustomDraftChange({ ...customDraft, to: e.target.value })}
              className="w-full min-w-0"
            />
          </div>
          <Button type="submit" disabled={customInvalid} className="mt-3 w-full py-2">
            Apply dates
          </Button>
        </form>
      )}
    </>
  );
};

/**
 * The one period control every screen uses: the month's name, which opens a
 * 12-month grid, and arrows to the month before and after. The grid is anchored
 * below the name at lg and in a `BottomSheet` below it. `allowCustom` adds "All
 * time" and custom dates, for the screens whose data isn't calendar-month
 * shaped (Transactions, Categorize); the arrows need a month, so they go away.
 *
 * Below lg the arrows sit in the top right corner of `ScreenHeader`, their
 * nearest positioned ancestor, so they are in the same place on every screen.
 *
 * The sheet is rendered *inside* the ref-wrapped div on purpose: the
 * outside-click effect below closes on any mousedown outside that ref, so a
 * sibling/portal sheet would close itself on its own first tap. `fixed`
 * positioning is unaffected by the nesting.
 */
export const PeriodSelector = ({
  selection,
  onSelect,
  allowCustom = false,
  titleYear,
}: {
  selection: PeriodSelection;
  onSelect: (selection: PeriodSelection) => void;
  allowCustom?: boolean;
  /** makes the month the page's title; its year shows only when it isn't this one */
  titleYear?: number;
}): React.ReactElement => {
  // the pick shows at once, so tapping an arrow again steps on from it
  const [shown, setShown] = useOptimistic(selection);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { historyFloorMonth } = usePlan();
  const [now, setNow] = useState(() => currentMonthNumber());
  const anchorMonth =
    shown.kind === 'month'
      ? shown.month
      : shown.kind === 'custom' && shown.from
        ? Number(shown.from.slice(0, 4)) * 100 + Number(shown.from.slice(5, 7))
        : now;
  const year = Math.floor(anchorMonth / 100);
  // Independent of the selected month's year, so ‹ › can browse years that
  // have no shown in them yet without changing what's actually applied.
  const [viewYear, setViewYear] = useState(year);
  const [customDraft, setCustomDraft] = useState({ from: '', to: '' });

  const openPicker = (): void => {
    const viewerNow = viewerMonth();
    setNow(viewerNow);
    setViewYear(shown.kind === 'all' ? Math.floor(viewerNow / 100) : year);
    const range = rangeFromSelection(shown);
    setCustomDraft({ from: range.from ?? '', to: range.to ?? '' });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent): void => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [open]);

  const close = useCallback((): void => setOpen(false), []);

  const select = (next: PeriodSelection): void => {
    setOpen(false);
    startTransition(() => {
      setShown(next);
      onSelect(next);
    });
  };

  const body = (
    <PeriodPickerBody
      selection={shown}
      now={now}
      viewYear={viewYear}
      onYearStep={(delta) => setViewYear((y) => y + delta)}
      onSelect={select}
      allowCustom={allowCustom}
      customDraft={customDraft}
      onCustomDraftChange={setCustomDraft}
      floorMonth={historyFloorMonth}
    />
  );

  const toggle = (): void => (open ? setOpen(false) : openPicker());

  const trigger =
    titleYear !== undefined && shown.kind === 'month' ? (
      <h1 className="font-display text-ink text-[29px] leading-[45px] tracking-[-0.015em] min-[350px]:text-[36px]">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="flex cursor-pointer items-start gap-1.5 text-left"
        >
          <span>
            {monthName(shown.month)}
            {year !== titleYear && (
              // under the month on phones, where both don't fit beside the arrows
              <span className="text-iris lg:font-display lg:text-ink block font-sans text-[17px] leading-6 font-semibold tracking-normal lg:inline lg:text-[36px] lg:leading-[45px] lg:font-extrabold lg:tracking-[-0.015em]">
                {' '}
                {year}
              </span>
            )}
            <span className="sr-only">, change month</span>
          </span>
          <ChevronDown size={24} strokeWidth={2.5} className="text-iris mt-3.5 shrink-0" />
        </button>
      </h1>
    ) : (
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="text-iris -my-2 flex min-h-11 cursor-pointer items-center gap-1.5 text-[17px] font-semibold hover:underline lg:my-0"
      >
        {periodSelectionLabel(shown)}
        <ChevronDown size={17} strokeWidth={2.5} />
      </button>
    );

  return (
    <div ref={ref} className="flex items-center gap-3 lg:gap-4">
      <div className="lg:relative">
        {trigger}
        {open && (
          <div className="hidden lg:block">
            <div className="bg-paper-raised rounded-card shadow-overlay absolute top-full left-0 z-20 mt-3 w-[320px] p-5">
              {body}
            </div>
          </div>
        )}
        <div className="lg:hidden">
          <BottomSheet open={open} onClose={close} title="Pick a period" titleHidden>
            {body}
          </BottomSheet>
        </div>
      </div>
      {shown.kind === 'month' && (
        <div
          className={cn(
            'absolute top-3 right-0 flex gap-2 lg:static',
            titleYear === undefined ? 'lg:order-first' : undefined,
          )}
        >
          <StepArrows
            unit="month"
            onStep={(delta) => select({ kind: 'month', month: shiftMonth(shown.month, delta) })}
            previousDisabled={historyFloorMonth !== null && shown.month <= historyFloorMonth}
            className="bg-paper-raised"
          />
        </div>
      )}
    </div>
  );
};

/**
 * Month-only selector backed by `?month=` (Overview, Budgets, Trends). Other
 * params survive a month change (Trends' `range`), except Overview's `day`,
 * which belongs to the month being left. The pick is also stored in the
 * shared period cookie, so the other screens open on it; a `month` arriving
 * in the URL (a link, back/forward) is stored the same way.
 */
export const PeriodPopover = ({
  month,
  basePath = '/dashboard',
  titleYear,
}: {
  month: number;
  basePath?: string;
  /** see `PeriodSelector` */
  titleYear?: number;
}): React.ReactElement => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlMonth = searchParams.get('month');

  useEffect(() => {
    // Only an explicit URL month is stored: a month derived from a stored
    // custom range must not overwrite that range.
    if (urlMonth) writePeriodCookie({ kind: 'month', month });
  }, [urlMonth, month]);

  const onSelect = (next: PeriodSelection): void => {
    if (next.kind !== 'month') return;
    writePeriodCookie(next);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('day');
    // Always explicit, even for the current month: a bare URL now means
    // "whatever was picked last", not "this month".
    params.set('month', String(next.month));
    router.push(`${basePath}?${params.toString()}`);
  };

  return (
    <PeriodSelector
      selection={{ kind: 'month', month }}
      onSelect={onSelect}
      titleYear={titleYear}
    />
  );
};

/**
 * Month, all-time or custom-range selector backed by `?from=&to=` on the
 * current path (Transactions, Categorize). Every other param is kept, so it
 * composes with the Transactions filters rather than resetting them.
 *
 * `shallow` updates the URL without a server round trip, for a screen that
 * filters on the client (Transactions). `fallback` is what the screen is
 * showing when the URL has no range (the stored selection, on Categorize).
 */
export const DateRangePopover = ({
  shallow = false,
  fallback,
}: {
  shallow?: boolean;
  fallback?: DateRange;
}): React.ReactElement => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlFrom = parseDateParam(searchParams.get('from'));
  const urlTo = parseDateParam(searchParams.get('to'));
  const hasUrlRange = !!(urlFrom || urlTo);
  const selection = selectionFromRange(
    hasUrlRange ? { from: urlFrom, to: urlTo } : (fallback ?? { from: null, to: null }),
  );

  useEffect(() => {
    // A range that arrives in the URL (a budget or trends drill-down, the
    // statement picker) becomes the shared selection too.
    if (hasUrlRange) writePeriodCookie(selectionFromRange({ from: urlFrom, to: urlTo }));
  }, [hasUrlRange, urlFrom, urlTo]);

  const onSelect = (next: PeriodSelection): void => {
    writePeriodCookie(next);
    const { from, to } = rangeFromSelection(next);
    const params = new URLSearchParams(searchParams.toString());
    if (from) params.set('from', from);
    else params.delete('from');
    if (to) params.set('to', to);
    else params.delete('to');
    const query = params.toString();
    const href = query ? `${pathname}?${query}` : pathname;
    if (shallow) window.history.replaceState(null, '', href);
    // Picking "All time" over a stored range leaves the URL unchanged (both
    // are bare), so only the cookie moved: re-render to pick it up.
    else if (href === `${pathname}${searchParams.size ? `?${searchParams}` : ''}`) router.refresh();
    else router.replace(href, { scroll: false });
  };

  return <PeriodSelector selection={selection} onSelect={onSelect} allowCustom />;
};
