import { cn } from '@/lib/cn';

/** One of several options where the picked one stays filled: categories, types, filters. */
export const choiceClass = (active: boolean): string =>
  cn(
    'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-control border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-9',
    active ? 'border-ink bg-ink text-on-ink' : 'border-control text-ink hover:border-ink',
  );

/** Tabs that switch the view: a sunk track with the current tab raised. */
export const TAB_TRACK = 'bg-paper-sunk flex gap-1 rounded-[14px] p-1';

/** `tight` is for tabs that must share a phone's width, however long their labels. */
export const tabClass = (active: boolean, tight = false): string =>
  cn(
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-control font-semibold whitespace-nowrap transition-colors lg:min-h-8',
    tight ? 'px-1 text-xs min-[375px]:text-sm' : 'px-3.5 text-sm',
    active ? 'bg-paper-raised text-ink' : 'text-ink-muted hover:text-ink',
  );
