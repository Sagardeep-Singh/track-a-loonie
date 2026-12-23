import { formatAmount } from '@/lib/format';

export type MonthTiming = {
  /** e.g. "December" */
  name: string;
  phase: 'past' | 'current' | 'future';
  daysInMonth: number;
  /** full days after today; the whole month when it hasn't started, 0 when it's over */
  daysLeft: number;
};

export type MonthSummary = { headline: string; detail: string };

/** The Overview's first two lines: what's left, and what that means per day. */
export const monthSummary = (limit: number, used: number, timing: MonthTiming): MonthSummary => {
  if (limit <= 0) {
    return { headline: 'No budget yet', detail: 'Set a budget to see what you can spend.' };
  }
  const leftCents = Math.round((limit - used) * 100);
  const amount = formatAmount(Math.abs(leftCents) / 100);
  const over = leftCents < 0;

  if (timing.phase === 'past') {
    return {
      headline: over ? `${amount} over` : `${amount} under`,
      detail: `You finished ${timing.name} ${over ? 'over' : 'under'} budget.`,
    };
  }
  if (over) {
    return {
      headline: `${amount} over`,
      detail: `That's more than you budgeted for ${timing.name}.`,
    };
  }
  if (timing.daysLeft === 0) {
    return {
      headline: `${amount} left to spend`,
      detail: `Today is the last day of ${timing.name}.`,
    };
  }
  const perDay = Math.floor(leftCents / 100 / timing.daysLeft);
  return {
    headline: `${amount} left to spend`,
    detail: `${perDay > 0 ? `About $${perDay.toLocaleString('en-US')}` : 'Less than $1'} a day until ${timing.name} ${timing.daysInMonth}.`,
  };
};
