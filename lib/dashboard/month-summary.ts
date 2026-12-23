import { formatMoney } from '@/lib/format';

export type MonthTiming = {
  /** e.g. "December" */
  name: string;
  phase: 'past' | 'current' | 'future';
  daysInMonth: number;
  /** full days after today; the whole month when it hasn't started, 0 when it's over */
  daysLeft: number;
};

export type MonthSummary = {
  /** whole dollars, inside the ring; null when there is no budget to measure against */
  amount: string | null;
  label: string;
  /** what the amount means, to the cent */
  line: string;
};

/** Whole dollars, cut rather than rounded so the ring never promises more than there is. */
const wholeDollars = (cents: number): string =>
  `$${Math.trunc(cents / 100).toLocaleString('en-US')}`;

/** The top of the Overview: what's left of the month, and what that means a day. */
export const monthSummary = (limit: number, used: number, timing: MonthTiming): MonthSummary => {
  if (limit <= 0) {
    return {
      amount: null,
      label: 'No budget yet',
      line: 'Set a budget to see what you can spend.',
    };
  }
  const leftCents = Math.round((limit - used) * 100);
  const over = leftCents < 0;
  const exact = formatMoney(Math.abs(leftCents) / 100);
  const amount = wholeDollars(Math.abs(leftCents));

  if (timing.phase === 'past') {
    return {
      amount,
      label: over ? 'over budget' : 'under budget',
      line:
        leftCents === 0
          ? `You finished ${timing.name} right on budget.`
          : `You finished ${timing.name} ${exact} ${over ? 'over' : 'under'}.`,
    };
  }
  if (over) {
    return { amount, label: 'over budget', line: `You are ${exact} over for ${timing.name}.` };
  }
  const label = 'left to spend';
  if (leftCents === 0) {
    return { amount, label, line: `You have used all of ${timing.name}’s budget.` };
  }
  if (timing.daysLeft === 0) {
    return { amount, label, line: `${exact} left for today.` };
  }
  const perDay = Math.floor(leftCents / timing.daysLeft) / 100;
  return {
    amount,
    label,
    line: `${formatMoney(perDay)} a day gets you to ${timing.name} ${timing.daysInMonth}.`,
  };
};

/** Names the budgets past their limit, so the total doesn't hide them. */
export const overLimitNote = (
  budgets: { categoryName: string; limit: string; spent: string }[],
  phase: MonthTiming['phase'],
): string => {
  if (budgets.length === 0) return '';
  const past = phase === 'past';
  const over = budgets
    .map((b) => ({
      name: b.categoryName,
      cents: Math.round((Number(b.spent) - Number(b.limit)) * 100),
    }))
    .filter((b) => b.cents > 0);
  const rest =
    over.length === budgets.length
      ? ''
      : ` Everything else ${past ? 'stayed' : 'is'} inside its limit.`;

  if (over.length === 0) return `Every budget ${past ? 'stayed' : 'is'} inside its limit.`;
  if (over.length === 1) {
    const [{ name, cents }] = over;
    return `${name} ${past ? 'went' : 'is'} ${formatMoney(cents / 100)} over.${rest}`;
  }
  const names =
    over.length === 2 ? over.map((b) => b.name).join(' and ') : `${over.length} budgets`;
  return `${names} ${past ? 'went' : 'are'} over their limits.${rest}`;
};
