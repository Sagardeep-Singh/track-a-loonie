import { cn } from '@/lib/cn';

/** One of several options where the picked one stays filled: categories, types, filters. */
export const choiceClass = (active: boolean): string =>
  cn(
    'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-9',
    active
      ? 'border-iris bg-iris text-paper-raised'
      : 'border-line bg-paper-raised text-ink hover:border-iris',
  );

/** Tabs that switch the view: a sunk track with the current tab raised. */
export const TAB_TRACK = 'bg-paper-sunk flex gap-1 rounded-xl p-1';

export const tabClass = (active: boolean): string =>
  cn(
    'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] px-3.5 text-sm font-semibold whitespace-nowrap transition-colors lg:min-h-8',
    active ? 'bg-paper-raised text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
  );
