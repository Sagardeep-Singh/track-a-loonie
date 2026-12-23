/** The one status scale every budget number, bar and ring uses. */
export type BudgetStatus = 'fine' | 'close' | 'over';

export const CLOSE_AT = 0.85;

export const budgetStatus = (spent: number, limit: number): BudgetStatus => {
  // compare in cents so a float residue can't tip an exactly-used budget over
  const spentCents = Math.round(spent * 100);
  const limitCents = Math.round(limit * 100);
  if (spentCents > limitCents) return 'over';
  return limitCents > 0 && spentCents >= limitCents * CLOSE_AT ? 'close' : 'fine';
};

export const STATUS_TEXT: Record<BudgetStatus, string> = {
  fine: 'text-ink',
  close: 'text-brass-text',
  over: 'text-rose',
};

export const STATUS_BAR: Record<BudgetStatus, string> = {
  fine: 'bg-sky',
  close: 'bg-brass',
  over: 'bg-rose',
};
